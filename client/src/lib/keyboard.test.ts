import { describe, expect, it } from 'vitest'
import type { Board } from './board'
import { applyAction } from './board'
import {
  arrowKey, backspace, clickCell, continueAfter, deleteAt, inferDirection, moveCursor, spellFrom, startCursor, toggleDirection, typeLetter, type Cursor,
} from './keyboard'
import { enterBlockedMessage, keyHelp } from './keyboard'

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
  it('deletes backwards like a text editor, crossings included', () => {
    let { b, cursor, typed } = type('COT', board, { x: 1, y: 0, dir: 'down' })
    let r = backspace(b, cursor, typed) // cursor on empty cell after T: steps back, deletes T
    expect(r.action).toEqual({ kind: 'return', tileId: 3 })
    expect(r.cursor).toEqual({ x: 1, y: 2, dir: 'down' })
    b = applyAction(b, r.action!)
    r = backspace(b, r.cursor, r.typed) // now empty again: steps back, deletes the O that was already there
    expect(r.action).toEqual({ kind: 'return', tileId: 9 })
    b = applyAction(b, r.action!)
    r = backspace(b, r.cursor, r.typed) // C
    expect(r.action).toEqual({ kind: 'return', tileId: 1 })
    expect(r.cursor).toEqual({ x: 1, y: 0, dir: 'down' })
  })

  it('deletes the tile under the cursor first, without moving', () => {
    const r = backspace(board, { x: 1, y: 1, dir: 'across' }, [])
    expect(r.action).toEqual({ kind: 'return', tileId: 9 })
    expect(r.cursor).toEqual({ x: 1, y: 1, dir: 'across' })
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
    expect(clickCell(board, startCursor, 3, 3)).toEqual({ x: 3, y: 3, dir: 'across' })
    expect(clickCell(board, startCursor, 0, 0).dir).toBe('down')
  })

  it('arrows across the current direction turn the cursor before moving it', () => {
    const turned = arrowKey(startCursor, 0, 1)
    expect(turned).toEqual({ x: 0, y: 0, dir: 'down' })
    expect(arrowKey(turned, 0, 1)).toEqual({ x: 0, y: 1, dir: 'down' })
    expect(arrowKey(turned, 1, 0)).toEqual({ x: 0, y: 0, dir: 'across' })
    expect(arrowKey(startCursor, 1, 0)).toEqual({ x: 1, y: 0, dir: 'across' })
  })
})

describe('inferDirection', () => {
  // CAT across at y=0, with O under the T (TO down).
  const g: typeof board = {
    rack: [],
    grid: [
      { id: 1, letter: 'C', x: 0, y: 0 }, { id: 2, letter: 'A', x: 1, y: 0 }, { id: 3, letter: 'T', x: 2, y: 0 },
      { id: 4, letter: 'O', x: 2, y: 1 },
    ],
  }
  it('crosses a letter in an across word by going down', () => expect(inferDirection(g, 1, 0, 'across')).toBe('down'))
  it('crosses a letter in a down word by going across', () => expect(inferDirection(g, 2, 1, 'down')).toBe('across'))
  it('continues down from a cell just below a tile', () => expect(inferDirection(g, 0, 1, 'across')).toBe('down'))
  it('continues across from a cell just beside a tile', () => expect(inferDirection(g, 3, 1, 'down')).toBe('across'))
  it('keeps the current direction when the neighbors disagree or are absent', () => {
    expect(inferDirection(g, 2, 0, 'across')).toBe('across') // T has both
    expect(inferDirection(g, 9, 9, 'down')).toBe('down')
  })
  it('clicking a letter of an across word points the cursor down', () =>
    expect(clickCell(g, startCursor, 1, 0)).toEqual({ x: 1, y: 0, dir: 'down' }))
})

describe('continueAfter', () => {
  // CAT across at y=0, with O under the T (TO down).
  const g: typeof board = {
    rack: [],
    grid: [
      { id: 1, letter: 'C', x: 0, y: 0 }, { id: 2, letter: 'A', x: 1, y: 0 }, { id: 3, letter: 'T', x: 2, y: 0 },
      { id: 4, letter: 'O', x: 2, y: 1 },
    ],
  }
  it('keeps going across after a tile laid on the end of an across word', () =>
    expect(continueAfter(g, 3, 0, 'down')).toEqual({ x: 4, y: 0, dir: 'across' }))
  it('keeps going down after a tile laid under a down word', () =>
    expect(continueAfter(g, 2, 2, 'across')).toEqual({ x: 2, y: 3, dir: 'down' }))
  it('steps over letters already there (a tile laid in front of a word)', () =>
    expect(continueAfter(g, -1, 0, 'down')).toEqual({ x: 3, y: 0, dir: 'across' }))
  it('uses the fallback for a lone tile', () =>
    expect(continueAfter(g, 9, 9, 'across')).toEqual({ x: 10, y: 9, dir: 'across' }))
})

describe('enterBlockedMessage', () => {
  it('says what DRAW!/DONE! is waiting for', () => {
    expect(enterBlockedMessage({ rackLeft: 2, teammatesLeft: 0, together: false })).toBe('Place all your tiles first.')
    expect(enterBlockedMessage({ rackLeft: 0, themeShort: '2 more Food words', teammatesLeft: 3, together: false })).toBe('Lay 2 more Food words first.')
    expect(enterBlockedMessage({ rackLeft: 0, teammatesLeft: 3, together: false })).toMatch(/your team.*3 left/)
    expect(enterBlockedMessage({ rackLeft: 0, teammatesLeft: 3, together: true })).toMatch(/everyone/)
    expect(enterBlockedMessage({ rackLeft: 0, teammatesLeft: 0, together: false })).toBeNull()
  })
})

describe('keyHelp', () => {
  it('says 1 for 1 in Co-op', () => {
    expect(keyHelp(true).find(([k]) => k === 'Shift + letter')?.[1]).toMatch(/1 new tile/)
    expect(keyHelp().find(([k]) => k === 'Shift + letter')?.[1]).toMatch(/3 new tiles/)
  })
})

describe('spellFrom', () => {
  // CAT across at y = 0.
  const cat: Board = { rack: [], grid: [{ id: 1, letter: 'C', x: 0, y: 0 }, { id: 2, letter: 'A', x: 1, y: 0 }, { id: 3, letter: 'T', x: 2, y: 0 }] }
  it('goes below a letter of an across word, to spell a crossing word from it', () => {
    expect(spellFrom(cat, startCursor, 2, 0)).toEqual({ x: 2, y: 1, dir: 'down' })
  })
  it('turns the other way when the same tile is tapped again, stepping past the word', () => {
    const down = spellFrom(cat, startCursor, 0, 0)
    expect(down).toEqual({ x: 0, y: 1, dir: 'down' })
    expect(spellFrom(cat, down, 0, 0)).toEqual({ x: 3, y: 0, dir: 'across' })
    expect(spellFrom(cat, { x: 3, y: 0, dir: 'across' }, 0, 0)).toEqual(down)
  })
  it('steps over letters already in the way', () => {
    const b: Board = { rack: [], grid: [...cat.grid, { id: 4, letter: 'O', x: 2, y: 1 }] }
    expect(spellFrom(b, startCursor, 2, 1)).toEqual({ x: 3, y: 1, dir: 'across' })
  })
})
