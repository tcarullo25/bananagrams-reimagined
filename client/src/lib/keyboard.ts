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
 * Delete like a text editor: take back the tile under the cursor; if that cell is empty, step back one
 * cell and take back the tile there. Any tile counts, typed or not.
 */
export function backspace(board: Board, cursor: Cursor, typed: number[]): KeyResult {
  if (tileAt(board, cursor.x, cursor.y)) return deleteAt(board, cursor, typed)
  const back = step(cursor, -1)
  return { ...deleteAt(board, back, typed), cursor: back }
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

/**
 * Arrow keys, crossword-app style: an arrow along the current direction moves the cursor; an arrow
 * across it turns the cursor to that direction first (press again to move).
 */
export function arrowKey(cursor: Cursor, dx: number, dy: number): Cursor {
  if (cursor.dir === 'across' && dy !== 0) return { ...cursor, dir: 'down' }
  if (cursor.dir === 'down' && dx !== 0) return { ...cursor, dir: 'across' }
  return moveCursor(cursor, dx, dy)
}

/**
 * The direction you most likely mean to type from a cell, judged from its neighbors:
 * - on a letter that's part of an across word → down (to cross it), and vice versa;
 * - on an empty cell just below/above a tile (and nothing beside it) → down; just beside one → across.
 * Returns `fallback` when the neighbors don't say.
 */
export function inferDirection(board: Board, x: number, y: number, fallback: Direction): Direction {
  const has = (cx: number, cy: number) => tileAt(board, cx, cy) !== undefined
  const horizontal = has(x - 1, y) || has(x + 1, y)
  const vertical = has(x, y - 1) || has(x, y + 1)
  if (has(x, y)) {
    if (horizontal && !vertical) return 'down'
    if (vertical && !horizontal) return 'across'
    return fallback
  }
  if (vertical && !horizontal) return 'down'
  if (horizontal && !vertical) return 'across'
  return fallback
}

/**
 * Where to keep typing after a tile is placed at (x, y) by hand (tap or click): along the word it joins,
 * so the next tile goes after it. Beside a tile only → across; above/below one only → down; otherwise
 * `fallback`. The cursor lands on the first empty cell after (x, y), stepping over letters already there.
 */
export function continueAfter(board: Board, x: number, y: number, fallback: Direction): Cursor {
  const has = (cx: number, cy: number) => tileAt(board, cx, cy) !== undefined
  const horizontal = has(x - 1, y) || has(x + 1, y)
  const vertical = has(x, y - 1) || has(x, y + 1)
  const dir = horizontal && !vertical ? 'across' : vertical && !horizontal ? 'down' : fallback
  let c = step({ x, y, dir }, 1)
  while (has(c.x, c.y)) c = step(c, 1)
  return c
}

export function toggleDirection(cursor: Cursor): Cursor {
  return { ...cursor, dir: cursor.dir === 'across' ? 'down' : 'across' }
}

/**
 * Clicking a cell moves the cursor there, pointing the way the neighbors suggest; clicking the
 * cursor's own cell flips direction.
 */
export function clickCell(board: Board, cursor: Cursor, x: number, y: number): Cursor {
  if (cursor.x === x && cursor.y === y) return toggleDirection(cursor)
  return { x, y, dir: inferDirection(board, x, y, cursor.dir) }
}

/**
 * Phones, while spelling: a tap on a placed tile starts a word from it (you can't tap that letter on the
 * rack). The cursor goes to the first empty cell after the tile, crossing the word it's in (`inferDirection`);
 * tapping the same tile again turns the other way.
 */
export function spellFrom(board: Board, cursor: Cursor, x: number, y: number): Cursor {
  const after = (dir: Direction): Cursor => {
    let c: Cursor = { x, y, dir }
    do c = step(c, 1); while (tileAt(board, c.x, c.y))
    return c
  }
  const first = after(inferDirection(board, x, y, cursor.dir))
  const same = first.x === cursor.x && first.y === cursor.y && first.dir === cursor.dir
  return same ? after(first.dir === 'across' ? 'down' : 'across') : first
}

/**
 * What Enter says when DRAW!/DONE! isn't ready, or null when there's nothing to explain (the button
 * itself is off for another reason, e.g. frozen).
 */
export function enterBlockedMessage(o: { rackLeft: number; themeShort?: string; teammatesLeft: number; together: boolean }): string | null {
  if (o.rackLeft > 0) return 'Place all your tiles first.'
  if (o.themeShort) return `Lay ${o.themeShort} first.`
  if (o.teammatesLeft > 0) return `Waiting for ${o.together ? 'everyone' : 'your team'} to place their tiles (${o.teammatesLeft} left).`
  return null
}

/** The shortcuts list; Co-op swaps 1 tile for 1 instead of 3. */
export const keyHelp = (oneForOne = false): [string, string][] =>
  KEY_HELP.map(([k, what]) => [k, k === 'Shift + letter' && oneForOne ? 'Swap that letter for 1 new tile' : what])

export const KEY_HELP: [string, string][] = [
  ['A–Z', 'Place that letter at the cursor and move on'],
  ['Backspace', 'Delete: takes back the tile under the cursor, or the one before it'],
  ['← ↑ → ↓', 'Move the cursor; an arrow across your direction turns the cursor first'],
  ['Space', 'Switch between across and down'],
  ['Click a cell', 'Move the cursor there, pointing the way the tiles around it suggest (click again to flip)'],
  ['Enter', 'DRAW! / DONE!'],
  ['Shift + letter', 'Swap that letter for 3 new tiles'],
  ['Esc', 'Cancel / close'],
  ['?', 'Show or hide this list'],
]
