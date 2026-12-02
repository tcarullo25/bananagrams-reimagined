import { describe, expect, it } from 'vitest'
import type { Board } from './board'
import { applyAction } from './board'
import { backspace, clickCell, deleteAt, moveCursor, startCursor, toggleDirection, typeLetter, type Cursor } from './keyboard'

const board: Board = {
  rack: [{ id: 1, letter: 'C' }, { id: 2, letter: 'A' }, { id: 3, letter: 'T' }, { id: 4, letter: 'A' }],
  grid: [{ id: 9, letter: 'O', x: 1, y: 1 }],
}

/** Types a word, applying each action, like the hook does. */
function type(word: string, b: Board, cursor: Cursor) {
  let typed: number[] = []
  const errors: string[] = []
  for (const ch of word) {
    const r = typeLetter(b, b.rack, cursor, ch, typed)
    if (r.action) b = applyAction(b, r.action)
    if (r.error) errors.push(r.error)
    cursor = r.cursor
    typed = r.typed
  }
  return { b, cursor, typed, errors }
}

describe('typeLetter', () => {
  it('places rack tiles across and advances', () => {
    const r = type('cat', board, startCursor)
    expect(r.b.grid.filter((t) => t.y === 0).map((t) => `${t.letter}${t.x}`)).toEqual(['C0', 'A1', 'T2'])
    expect(r.cursor).toEqual({ x: 3, y: 0, dir: 'across' })
    expect(r.b.rack.map((t) => t.letter)).toEqual(['A'])
  })

  it('types down, stepping through a letter already on the grid', () => {
    const r = type('COT', board, { x: 1, y: 0, dir: 'down' })
    expect(r.errors).toEqual([])
    expect(r.b.grid.map((t) => `${t.letter}${t.x},${t.y}`).sort()).toEqual(['C1,0', 'O1,1', 'T1,2'])
    expect(r.typed).toEqual([1, 3]) // the O wasn't typed by us
  })

  it('refuses a different letter on an occupied cell, and letters not on the rack', () => {
    expect(typeLetter(board, board.rack, { x: 1, y: 1, dir: 'across' }, 'c', []).error).toBe('That spot is taken.')
    expect(typeLetter(board, board.rack, startCursor, 'z', []).error).toBe('No Z on your rack.')
  })

  it('uses each duplicate letter once', () => {
    const r = type('AA', board, startCursor)
    expect(r.errors).toEqual([])
    expect(r.typed).toEqual([2, 4])
  })
})

describe('backspace and delete', () => {
  it('takes back typed letters in reverse, skipping crossings', () => {
    let { b, cursor, typed } = type('COT', board, { x: 1, y: 0, dir: 'down' })
    let r = backspace(b, cursor, typed) // T
    expect(r.action).toEqual({ kind: 'return', tileId: 3 })
    b = applyAction(b, r.action!)
    r = backspace(b, r.cursor, r.typed) // O: not ours, just step back
    expect(r.action).toBeUndefined()
    r = backspace(b, r.cursor, r.typed) // C
    expect(r.action).toEqual({ kind: 'return', tileId: 1 })
    expect(r.cursor).toEqual({ x: 1, y: 0, dir: 'down' })
  })

  it('delete takes back the tile under the cursor', () => {
    expect(deleteAt(board, { x: 1, y: 1, dir: 'across' }, []).action).toEqual({ kind: 'return', tileId: 9 })
    expect(deleteAt(board, startCursor, []).action).toBeUndefined()
  })
})

describe('cursor', () => {
  it('moves, toggles and follows clicks', () => {
    expect(moveCursor(startCursor, -1, 2)).toEqual({ x: -1, y: 2, dir: 'across' })
    expect(toggleDirection(startCursor).dir).toBe('down')
    expect(clickCell(startCursor, 3, 3)).toEqual({ x: 3, y: 3, dir: 'across' })
    expect(clickCell(startCursor, 0, 0).dir).toBe('down')
  })
})
