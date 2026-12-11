import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { shiftMoves, wordAt, type Board, type BoardAction } from '../lib/board'
import type { GridSurfaceHandle } from '../components/GridSurface'

export type TileSource = 'rack' | 'grid'
/** `word`: tile ids of a whole word picked up with a long press (`tileId` is the pressed one). */
export interface Selection { tileId: number; from: TileSource; word?: number[] }
/** Set when a drag starts (x, y = where it started); later positions go to `onDragMove`, not state. */
export interface DragState { tileId: number; letter: string; from: TileSource; x: number; y: number }

const DRAG_THRESHOLD = 8
const LONG_PRESS_MS = 450

/**
 * A tile handles its own taps on pointerup. The browser's click for that same tap comes after, and lands on
 * whatever the layout moved under the finger by then (a typed tile empties a rack row, the tray shrinks, and
 * Undo is under the finger). Swallow that one click; the next touch or a short wait cancels this.
 */
function swallowNextClick() {
  const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); done() }
  const done = () => {
    window.removeEventListener('click', swallow, true)
    window.removeEventListener('pointerdown', done, true)
    clearTimeout(timer)
  }
  window.addEventListener('click', swallow, true)
  window.addEventListener('pointerdown', done, true)
  const timer = setTimeout(done, 600)
}

/**
 * Tap-to-place and drag-and-drop for tiles (DESIGN.md §7.2).
 * Tap: select a tile, then tap a cell (place / move) or the rack (return).
 * Drag: rack → cell, cell → cell, cell → rack, or any tile → Swap.
 * Long-press a placed tile: select its whole word; then tap (or drag to) a cell to move the word so the
 * pressed tile lands there, or tap (or drag to) the rack to take the whole word back.
 */
export function useTileInteraction(opts: {
  grid: RefObject<GridSurfaceHandle | null>
  board: Board
  act: (a: BoardAction) => void
  requestSwap: (tileId: number) => void
  enabled: boolean
  /** Called on every pointer move during a drag (move the ghost here; no re-render). */
  onDragMove?: (x: number, y: number) => void
  /** A drag began (phones leave tap-to-type). */
  onDragStart?: () => void
  /** A tap on a rack tile with nothing selected; return true if it was handled (tap-to-type placed it). */
  onRackTileTap?: (tile: { id: number; letter: string }) => boolean
  /** A quick tap on a placed tile with nothing selected; return true if it was handled (tap-to-type cursor). */
  onGridTileTap?: (tile: { id: number; letter: string }) => boolean
}) {
  const [selection, setSelection] = useState<Selection | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  /** The dragged tile is over the SWAP token (drop feedback). */
  const [overSwap, setOverSwap] = useState(false)
  const latest = useRef(opts)
  latest.current = opts
  const selectionRef = useRef(selection)
  selectionRef.current = selection

  // Drop a selection whose tile went away (swapped, round ended, rolled back).
  useEffect(() => {
    if (!selection) return
    const { rack, grid } = opts.board
    const stillThere = selection.from === 'rack'
      ? rack.some((t) => t.id === selection.tileId)
      : grid.some((t) => t.id === selection.tileId)
    if (!stillThere) setSelection(null)
  }, [opts.board, selection])

  const moveTo = useCallback((tileId: number, from: TileSource, cell: { x: number; y: number }, word?: number[]) => {
    const { act, board } = latest.current
    if (word && word.length > 1) {
      const tiles = board.grid.filter((t) => word.includes(t.id))
      const anchor = tiles.find((t) => t.id === tileId)
      if (anchor) act({ kind: 'moveMany', moves: shiftMoves(tiles, anchor, cell) })
      return
    }
    act(from === 'rack' ? { kind: 'place', tileId, ...cell } : { kind: 'move', tileId, ...cell })
  }, [])

  const returnTiles = useCallback((ids: number[]) => {
    for (const tileId of ids) latest.current.act({ kind: 'return', tileId })
  }, [])

  const dropAt = useCallback((clientX: number, clientY: number, tileId: number, from: TileSource, word?: number[]) => {
    const target = (document.elementFromPoint(clientX, clientY)?.closest('[data-drop]') as HTMLElement | null)?.dataset.drop
    const { grid, requestSwap } = latest.current
    if (target === 'grid') {
      const cell = grid.current?.cellAt(clientX, clientY)
      if (cell) moveTo(tileId, from, cell, word)
    } else if (target === 'rack' && from === 'grid') {
      returnTiles(word && word.length > 1 ? word : [tileId])
    } else if (target === 'swap' && !(word && word.length > 1)) {
      requestSwap(tileId)
    }
  }, [moveTo, returnTiles])

  const tapTile = useCallback((tileId: number, from: TileSource) => {
    setSelection((cur) => (cur?.tileId === tileId ? null : { tileId, from }))
  }, [])

  const onTilePointerDown = useCallback((e: React.PointerEvent, tile: { id: number; letter: string }, from: TileSource) => {
    if (!latest.current.enabled) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    const pointerId = e.pointerId
    const startX = e.clientX, startY = e.clientY
    let dragging = false
    // Long press on a placed tile picks up its whole word.
    let word: number[] | undefined
    const timer = from === 'grid' ? setTimeout(() => {
      if (dragging) return
      word = wordAt(latest.current.board.grid, tile.id).map((t) => t.id)
      setSelection({ tileId: tile.id, from, word })
      navigator.vibrate?.(10)
    }, LONG_PRESS_MS) : undefined

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) > DRAG_THRESHOLD) {
        dragging = true
        clearTimeout(timer)
        if (!word) setSelection(null)
        setDrag({ tileId: tile.id, letter: tile.letter, from, x: ev.clientX, y: ev.clientY })
        latest.current.onDragStart?.()
      }
      if (dragging) {
        latest.current.onDragMove?.(ev.clientX, ev.clientY)
        const over = !!document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-drop="swap"]')
        setOverSwap((prev) => (prev === over ? prev : over))
      }
    }
    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      clearTimeout(timer)
      if (ev.type === 'pointerup') swallowNextClick()
      if (dragging) {
        setDrag(null)
        setOverSwap(false)
        if (word) setSelection(null)
        if (ev.type === 'pointerup') dropAt(ev.clientX, ev.clientY, tile.id, from, word)
      } else if (ev.type === 'pointerup' && !word) {
        const handler = from === 'rack' ? latest.current.onRackTileTap : latest.current.onGridTileTap
        const typed = !selectionRef.current && handler?.(tile)
        if (!typed) tapTile(tile.id, from)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }, [dropAt, tapTile])

  const tapCell = useCallback((cell: { x: number; y: number }) => {
    const sel = selectionRef.current
    if (!sel || !latest.current.enabled) return
    moveTo(sel.tileId, sel.from, cell, sel.word)
    setSelection(null)
  }, [moveTo])

  const tapRack = useCallback(() => {
    const sel = selectionRef.current
    if (sel?.from === 'grid' && latest.current.enabled) returnTiles(sel.word && sel.word.length > 1 ? sel.word : [sel.tileId])
    setSelection(null)
  }, [returnTiles])

  return {
    selection, drag, overSwap, onTilePointerDown, tapCell, tapRack,
    clearSelection: useCallback(() => setSelection(null), []),
  }
}
