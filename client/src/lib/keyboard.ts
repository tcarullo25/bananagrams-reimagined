import type { Board, BoardAction } from './board'
import type { TileDto } from './contracts'

/**
 * Keyboard play (crossword style): a cursor on the grid with a direction. Pure functions so the
 * behavior is unit tested; the hook in hooks/useKeyboardPlay.ts wires them to key presses.
 */
export type Direction = 'across' | 'down'
export interface Cursor { x: number; y: number; dir: Direction }

export interface KeyResult {
  cursor: Cursor
  action?: BoardAction
  /** Tile ids typed since the cursor last jumped; Backspace only takes these back. */
  typed: number[]
  error?: string
}

export const startCursor: Cursor = { x: 0, y: 0, dir: 'across' }

const step = (c: Cursor, by: number): Cursor =>
  c.dir === 'across' ? { ...c, x: c.x + by } : { ...c, y: c.y + by }

const tileAt = (board: Board, x: number, y: number) => board.grid.find((t) => t.x === x && t.y === y)

/** Type a letter at the cursor: place a matching rack tile, or step over the same letter already there. */
export function typeLetter(board: Board, rack: TileDto[], cursor: Cursor, letter: string, typed: number[]): KeyResult {
  const L = letter.toUpperCase()
  const here = tileAt(board, cursor.x, cursor.y)
  if (here) {
    if (here.letter === L) return { cursor: step(cursor, 1), typed }
    return { cursor, typed, error: 'That spot is taken.' }
  }
  const tile = rack.find((t) => t.letter === L)
  if (!tile) return { cursor, typed, error: `No ${L} on your rack.` }
  return {
    cursor: step(cursor, 1),
    action: { kind: 'place', tileId: tile.id, x: cursor.x, y: cursor.y },
    typed: [...typed, tile.id],
  }
}

/**
 * Step back one cell; take that tile back to the rack if it was typed in this run. Letters that were
 * already on the grid (crossings) are stepped over, not removed.
 */
export function backspace(board: Board, cursor: Cursor, typed: number[]): KeyResult {
  const back = step(cursor, -1)
  const tile = tileAt(board, back.x, back.y)
  if (tile && typed.includes(tile.id)) {
    return { cursor: back, action: { kind: 'return', tileId: tile.id }, typed: typed.filter((id) => id !== tile.id) }
  }
  return { cursor: back, typed }
}

/** Take back whatever tile is under the cursor. */
export function deleteAt(board: Board, cursor: Cursor, typed: number[]): KeyResult {
  const tile = tileAt(board, cursor.x, cursor.y)
  if (!tile) return { cursor, typed }
  return { cursor, action: { kind: 'return', tileId: tile.id }, typed: typed.filter((id) => id !== tile.id) }
}

export function moveCursor(cursor: Cursor, dx: number, dy: number): Cursor {
  return { ...cursor, x: cursor.x + dx, y: cursor.y + dy }
}

export function toggleDirection(cursor: Cursor): Cursor {
  return { ...cursor, dir: cursor.dir === 'across' ? 'down' : 'across' }
}

/** Clicking a cell moves the cursor there; clicking the cursor's own cell flips direction. */
export function clickCell(cursor: Cursor, x: number, y: number): Cursor {
  return cursor.x === x && cursor.y === y ? toggleDirection(cursor) : { ...cursor, x, y }
}

export const KEY_HELP: [string, string][] = [
  ['A–Z', 'Place that letter at the cursor and move on'],
  ['Backspace', 'Take back the last letter you typed'],
  ['Delete', 'Take back the tile under the cursor'],
  ['← ↑ → ↓', 'Move the cursor'],
  ['Space', 'Switch between across and down'],
  ['Click a cell', 'Move the cursor there (click again to switch direction)'],
  ['Enter', 'DRAW! / DONE!'],
  ['Shift + letter', 'Swap that letter for 3 new tiles'],
  ['Esc', 'Cancel / close'],
  ['?', 'Show or hide this list'],
]
