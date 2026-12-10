import { describe, expect, it } from 'vitest'
import {
  alphabeticalOrder, applyAction, displayRack, displayedBoard, extractWords, formatClock, lastPlaced, orderRack, shiftMoves, shuffledOrder, wordAt, type Board,
} from './board'

const board: Board = {
  rack: [{ id: 1, letter: 'C' }, { id: 2, letter: 'A' }, { id: 3, letter: 'T' }],
  grid: [{ id: 4, letter: 'S', x: 0, y: 0 }],
}

describe('applyAction', () => {
  it('places a rack tile on an empty cell', () => {
    const b = applyAction(board, { kind: 'place', tileId: 1, x: 1, y: 0 })
    expect(b.rack.map((t) => t.id)).toEqual([2, 3])
    expect(b.grid).toContainEqual({ id: 1, letter: 'C', x: 1, y: 0 })
  })

  it('refuses to place on an occupied cell or a tile not in the rack', () => {
    expect(applyAction(board, { kind: 'place', tileId: 1, x: 0, y: 0 })).toBe(board)
    expect(applyAction(board, { kind: 'place', tileId: 4, x: 5, y: 5 })).toBe(board)
  })

  it('moves a grid tile, and moving onto itself is fine', () => {
    expect(applyAction(board, { kind: 'move', tileId: 4, x: 2, y: 3 }).grid).toEqual([{ id: 4, letter: 'S', x: 2, y: 3 }])
    expect(applyAction(board, { kind: 'move', tileId: 4, x: 0, y: 0 }).grid).toEqual(board.grid)
  })

  it('returns a grid tile to the end of the rack', () => {
    const b = applyAction(board, { kind: 'return', tileId: 4 })
    expect(b.grid).toEqual([])
    expect(b.rack.at(-1)).toEqual({ id: 4, letter: 'S' })
  })

  it('moves many tiles atomically, mixing rack and grid', () => {
    const b = applyAction(board, {
      kind: 'moveMany',
      moves: [{ tileId: 1, x: 0, y: 0 }, { tileId: 4, x: 1, y: 0 }],
    })
    expect(b.grid).toEqual([{ id: 1, letter: 'C', x: 0, y: 0 }, { id: 4, letter: 'S', x: 1, y: 0 }])
    expect(b.rack.map((t) => t.id)).toEqual([2, 3])
  })

  it('rejects a multi-move with colliding targets', () => {
    const b = applyAction(board, { kind: 'moveMany', moves: [{ tileId: 1, x: 5, y: 5 }, { tileId: 2, x: 5, y: 5 }] })
    expect(b).toBe(board)
  })

  it('removes a swapped tile from rack or grid', () => {
    expect(applyAction(board, { kind: 'swap', tileId: 2 }).rack.map((t) => t.id)).toEqual([1, 3])
    expect(applyAction(board, { kind: 'swap', tileId: 4 }).grid).toEqual([])
  })
})

describe('displayedBoard', () => {
  it('replays pending actions over server state, so dropping a pending action rolls it back', () => {
    const pending = [
      { id: 'a', action: { kind: 'place', tileId: 1, x: 1, y: 0 } as const },
      { id: 'b', action: { kind: 'place', tileId: 2, x: 2, y: 0 } as const },
    ]
    expect(displayedBoard(board, pending).grid).toHaveLength(3)
    expect(displayedBoard(board, pending.slice(1)).grid).toHaveLength(2)
    expect(displayedBoard(board, [])).toBe(board)
  })
})

describe('rack ordering', () => {
  it('keeps remembered order and appends new tiles', () => {
    const rack = [{ id: 1, letter: 'C' }, { id: 2, letter: 'A' }, { id: 9, letter: 'Z' }]
    expect(orderRack(rack, [2, 1]).map((t) => t.id)).toEqual([2, 1, 9])
  })

  it('alphabetizes', () => expect(alphabeticalOrder(board.rack)).toEqual([2, 1, 3]))

  it('shuffles to a permutation', () => {
    const ids = shuffledOrder(board.rack, () => 0)
    expect([...ids].sort()).toEqual([1, 2, 3])
  })
})

describe('displayRack', () => {
  const rack = [{ id: 1, letter: 'T' }, { id: 2, letter: 'A' }, { id: 3, letter: 'C' }, { id: 4, letter: 'A' }]
  it('sorts A to Z by default, so new tiles slot into place', () =>
    expect(displayRack(rack, null).map((t) => t.letter).join('')).toBe('AACT'))
  it('keeps a custom (shuffled) order, appending new tiles', () =>
    expect(displayRack(rack, [3, 1]).map((t) => t.id)).toEqual([3, 1, 2, 4]))
})

describe('wordAt and shiftMoves', () => {
  // CAT across, with O and E under the T (TOE down).
  const grid = [
    { id: 1, letter: 'C', x: 0, y: 0 }, { id: 2, letter: 'A', x: 1, y: 0 }, { id: 3, letter: 'T', x: 2, y: 0 },
    { id: 4, letter: 'O', x: 2, y: 1 }, { id: 5, letter: 'E', x: 2, y: 2 },
  ]
  it('prefers the across word, else the down word, else the lone tile', () => {
    expect(wordAt(grid, 1).map((t) => t.letter).join('')).toBe('CAT')
    expect(wordAt(grid, 3).map((t) => t.letter).join('')).toBe('CAT')
    expect(wordAt(grid, 5).map((t) => t.letter).join('')).toBe('TOE')
    expect(wordAt([{ id: 9, letter: 'Q', x: 5, y: 5 }], 9)).toHaveLength(1)
    expect(wordAt(grid, 42)).toEqual([])
  })
  it('shifts a word so the pressed tile lands on the target', () => {
    const cat = wordAt(grid, 2)
    expect(shiftMoves(cat, cat[1], { x: 5, y: 3 })).toEqual([
      { tileId: 1, x: 4, y: 3 }, { tileId: 2, x: 5, y: 3 }, { tileId: 3, x: 6, y: 3 },
    ])
  })
})

describe('extractWords', () => {
  it('finds across and down words', () => {
    const grid = [
      { id: 1, letter: 'C', x: 0, y: 0 }, { id: 2, letter: 'A', x: 1, y: 0 }, { id: 3, letter: 'T', x: 2, y: 0 },
      { id: 4, letter: 'O', x: 2, y: 1 }, { id: 5, letter: 'E', x: 2, y: 2 },
    ]
    expect(extractWords(grid).map((w) => w.text)).toEqual(['CAT', 'TOE'])
  })
})

describe('formatClock', () => {
  it('formats minutes and seconds', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(65.9)).toBe('1:05')
    expect(formatClock(600)).toBe('10:00')
  })
})

describe('lastPlaced', () => {
  const grid = [{ id: 4, letter: 'S', x: 0, y: 0 }, { id: 7, letter: 'O', x: 1, y: 0 }]
  it('picks the newest placement still on the grid', () => {
    expect(lastPlaced([4, 7], grid)).toBe(7)
    expect(lastPlaced([7, 4, 9], grid)).toBe(4)
  })
  it('is null when nothing placed is left', () => {
    expect(lastPlaced([], grid)).toBeNull()
    expect(lastPlaced([9], grid)).toBeNull()
  })
})
