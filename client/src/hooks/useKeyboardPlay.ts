import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { applyAction, type Board, type BoardAction } from '../lib/board'
import type { TileDto } from '../lib/contracts'
import {
  arrowKey, backspace, clickCell as clickCellLogic, continueAfter, deleteAt, spellFrom as spellFromLogic, startCursor, toggleDirection, typeLetter, type Cursor,
} from '../lib/keyboard'
import type { GridSurfaceHandle } from '../components/GridSurface'

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}

/**
 * Keyboard play for PC (see lib/keyboard.ts). Active from the start on devices with a mouse,
 * or after the first key press anywhere. Taps and drags keep working alongside it.
 */
export function useKeyboardPlay(opts: {
  board: Board
  rack: TileDto[]
  act: (a: BoardAction) => void
  enabled: boolean
  /** A dialog is open: let it handle Enter / Esc. */
  paused: boolean
  primaryReady: boolean
  /** Why DRAW!/DONE! is waiting, said when Enter is pressed (null: say nothing). */
  primaryBlocked: string | null
  onPrimary: () => void
  onSwapRequest: (tileId: number) => void
  onError: (text: string) => void
  grid: RefObject<GridSurfaceHandle | null>
  /** Changing this (e.g. the round number) puts the cursor back at the start. */
  resetKey: unknown
}) {
  const [cursor, setCursorState] = useState<Cursor>(startCursor)
  const [active, setActive] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches)
  const [showHelp, setShowHelp] = useState(false)

  const latest = useRef(opts)
  latest.current = opts
  const cursorRef = useRef(cursor)
  const typed = useRef<number[]>([])
  // Board as of the last key, so fast typing doesn't reuse a tile before React re-renders.
  const board = useRef(opts.board)
  const rack = useRef(opts.rack)
  board.current = opts.board
  rack.current = opts.rack

  const setCursor = useCallback((c: Cursor, jumped = false, pan = true) => {
    cursorRef.current = c
    setCursorState(c)
    if (jumped) typed.current = []
    if (pan) latest.current.grid.current?.ensureVisible(c)
  }, [])

  useEffect(() => {
    typed.current = []
    cursorRef.current = startCursor
    setCursorState(startCursor)
  }, [opts.resetKey])

  const send = useCallback((action: BoardAction | undefined) => {
    if (!action) return
    latest.current.act(action)
    board.current = applyAction(board.current, action)
    rack.current = action.kind === 'place'
      ? rack.current.filter((t) => t.id !== action.tileId)
      : board.current.rack.filter((t) => !rack.current.some((r) => r.id === t.id)).concat(rack.current)
  }, [])

  // Typing and Backspace, shared by the keyboard and by tap-to-type on phones (tap a rack tile = type it).
  // Returns the id of the tile it placed, if any. `pan: false` leaves the view still (see useTapTyping).
  const type = useCallback((letter: string, pan = true) => {
    const r = typeLetter(board.current, rack.current, cursorRef.current, letter, typed.current)
    if (r.error) latest.current.onError(r.error)
    send(r.action)
    typed.current = r.typed
    setCursor(r.cursor, false, pan)
    return r.action?.kind === 'place' ? r.action.tileId : undefined
  }, [send, setCursor])

  const erase = useCallback(() => {
    const r = backspace(board.current, cursorRef.current, typed.current)
    send(r.action)
    typed.current = r.typed
    setCursor(r.cursor)
  }, [send, setCursor])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const o = latest.current

      if (e.key === '?') { setShowHelp((v) => !v); setActive(true); e.preventDefault(); return }
      if (e.key === 'Escape') { setShowHelp(false); return }
      if (o.paused || !o.enabled) return

      const c = cursorRef.current
      let handled = true
      if (/^[a-z]$/i.test(e.key)) {
        if (e.shiftKey) {
          const tile = rack.current.find((t) => t.letter === e.key.toUpperCase())
          if (tile) o.onSwapRequest(tile.id)
          else o.onError(`No ${e.key.toUpperCase()} on your rack.`)
        } else {
          type(e.key)
        }
      } else if (e.key === 'Backspace') {
        erase()
      } else if (e.key === 'Delete') {
        const r = deleteAt(board.current, c, typed.current)
        send(r.action)
        typed.current = r.typed
      } else if (e.key in ARROWS) {
        const [dx, dy] = ARROWS[e.key]
        setCursor(arrowKey(c, dx, dy), true)
      } else if (e.key === ' ') {
        setCursor(toggleDirection(c), true)
      } else if (e.key === 'Enter') {
        if (o.primaryReady) o.onPrimary()
        else if (board.current.rack.length > 0) o.onError('Place all your tiles first.')
        else if (o.primaryBlocked) o.onError(o.primaryBlocked)
      } else {
        handled = false
      }
      if (handled) {
        e.preventDefault()
        setActive(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [send, setCursor, type, erase])

  const clickCell = useCallback((cell: { x: number; y: number }) => {
    setActive(true)
    setCursor(clickCellLogic(board.current, cursorRef.current, cell.x, cell.y), true)
  }, [setCursor])

  /**
   * A tile was just placed at `cell` by hand: put the cursor after it, along the word it joins. The view
   * stays still: the player's finger is right there, and the grid moving would throw off their next tap.
   */
  const continueFrom = useCallback((cell: { x: number; y: number }) => {
    setActive(true)
    setCursor(continueAfter(board.current, cell.x, cell.y, cursorRef.current.dir), true, false)
  }, [setCursor])

  /** Hides the cursor until the next key press or cell click (phones leaving tap-to-type). */
  const deactivate = useCallback(() => setActive(false), [])

  /** Puts the cursor on `cell`, keeping its direction (Undo while tap-typing). */
  const placeCursor = useCallback((cell: { x: number; y: number }) => {
    setCursor({ ...cell, dir: cursorRef.current.dir }, true, false)
  }, [setCursor])

  /** Phones: a placed tile was tapped while spelling; spell on from it (the view stays still, as above). */
  const spellFrom = useCallback((cell: { x: number; y: number }) => {
    setActive(true)
    setCursor(spellFromLogic(board.current, cursorRef.current, cell.x, cell.y), true, false)
  }, [setCursor])

  return { cursor, active, showHelp, setShowHelp, clickCell, continueFrom, spellFrom, placeCursor, type, erase, deactivate }
}
