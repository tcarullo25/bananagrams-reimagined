import { useCallback, useRef, useState } from 'react'
import type { Board, BoardAction } from '../lib/board'

interface Keyboard {
  active: boolean
  cursor: { x: number; y: number }
  clickCell: (cell: { x: number; y: number }) => void
  continueFrom: (cell: { x: number; y: number }) => void
  spellFrom: (cell: { x: number; y: number }) => void
  type: (letter: string, pan?: boolean) => number | undefined
  placeCursor: (cell: { x: number; y: number }) => void
  deactivate: () => void
}

type Cell = { x: number; y: number }

/**
 * Tap-to-type on touch screens: a crossword cursor on the grid, and each tap on a rack tile types that tile
 * in at the cursor and moves on. It starts by tapping an empty square, or by placing a tile the usual way
 * (tap the tile, then the square): the cursor then waits after it, along the word it joins. Tap the cursor's
 * square to turn it; tap a placed tile to spell on from it (again to turn); drag a tile or tap the rack's empty
 * space to stop. Mouse users keep select-then-place.
 *
 * Placing a tile starts typing without being asked, so the old habit must still work: the first tile typed
 * after a placement is only "pending". Tapping an empty square next (not the cursor's) moves it there (tile, square, tile,
 * square places each tile where it was aimed); tapping the rack takes it back, SWAP swaps it. A second tile
 * typed in a row means the player is typing, and the pending tile stays.
 */
export function useTapTyping(keyboard: Keyboard, opts: {
  round: number | undefined
  enabled: boolean
  board: Board
  act: (a: BoardAction) => void
  onFirstUse: () => void
}) {
  const { round, enabled, board, act, onFirstUse } = opts
  const [coarse] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
  const [onRound, setOnRound] = useState<number | undefined | null>(null)
  const told = useRef(false)
  /** Started by a placement, not by tapping a square (pending tiles apply). */
  const auto = useRef(false)
  const pending = useRef<number | null>(null)
  const typing = coarse && enabled && keyboard.active && onRound === round

  const { clickCell, continueFrom, spellFrom, placeCursor, type, deactivate } = keyboard
  const begin = useCallback((fromPlacement: boolean) => {
    auto.current = fromPlacement
    pending.current = null
    setOnRound(round)
    if (!told.current) { told.current = true; onFirstUse() }
  }, [round, onFirstUse])

  /** Tap on an empty square with nothing selected. */
  const start = useCallback((cell: Cell) => { clickCell(cell); begin(false) }, [clickCell, begin])

  /** A tile was just placed at `cell` by tap: wait after it for the next one. */
  const placed = useCallback((cell: Cell) => {
    if (!coarse || !enabled) return
    continueFrom(cell)
    begin(true)
  }, [coarse, enabled, continueFrom, begin])

  /**
   * Leaves tap-to-type. On a tap on the rack a pending tile goes back (as if it had only been selected);
   * on a drag it stays where it is.
   */
  const stop = useCallback((returnPending = false) => {
    if (returnPending && pending.current !== null) act({ kind: 'return', tileId: pending.current })
    pending.current = null
    if (onRound === null) return
    setOnRound(null)
    deactivate()
  }, [onRound, deactivate, act])

  /** A tap on a rack tile: typed in at the cursor while tap-to-type is on (returns whether it was). */
  const tapTile = useCallback((letter: string) => {
    if (!typing) return false
    // A pending tile may be about to move where the player aims, so don't pan the grid under them yet.
    const id = type(letter, !(auto.current && pending.current === null))
    if (auto.current && id !== undefined) {
      if (pending.current === null) pending.current = id
      else { pending.current = null; auto.current = false }
    }
    return true
  }, [typing, type])

  /** A tap on a grid square while a tile is pending; returns whether it was handled here. */
  const tapCell = useCallback((cell: Cell) => {
    const id = pending.current
    if (!typing || id === null) return false
    pending.current = null
    // The cursor's own square turns the cursor (the pending tile stays put).
    if (cell.x === keyboard.cursor.x && cell.y === keyboard.cursor.y) return false
    const here = board.grid.find((t) => t.x === cell.x && t.y === cell.y)
    if (here?.id === id) return true // tapped where it already went: keep it, carry on
    if (here) return false
    act({ kind: 'move', tileId: id, ...cell })
    continueFrom(cell)
    return true
  }, [typing, board, act, continueFrom, keyboard.cursor])

  /** A tap on a placed tile while typing: spell a word on from it. A pending tile stays where it is. */
  const tapPlaced = useCallback((cell: Cell) => {
    if (!typing) return false
    pending.current = null
    auto.current = false
    spellFrom(cell)
    return true
  }, [typing, spellFrom])

  /** Undo while typing took back the tile that was on `cell`: the cursor goes there, so the next tap refills it. */
  const undone = useCallback((cell: Cell | null) => {
    pending.current = null
    if (cell) placeCursor(cell)
  }, [placeCursor])

  /** SWAP tapped: the pending tile goes back to the rack and its id is returned to swap. */
  const takePending = useCallback(() => {
    const id = pending.current
    if (id === null) return null
    pending.current = null
    act({ kind: 'return', tileId: id })
    return id
  }, [act])

  return { available: coarse && enabled, typing, start, placed, stop, tapTile, tapCell, tapPlaced, takePending, undone }
}
