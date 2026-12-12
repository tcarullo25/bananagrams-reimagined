import { describe, expect, it } from 'vitest'
import { checkGrid, invalidCells, isConnected } from './assist'

const dict = new Set(['CAT', 'CATS', 'AT', 'TOE'])
const row = (word: string, y = 0) => [...word].map((letter, x) => ({ id: x + y * 10, letter, x, y }))

describe('invalidCells', () => {
  it('marks every cell of a word that is not allowed', () => {
    expect([...invalidCells(row('TAC'), dict, 2)].sort()).toEqual(['0,0', '1,0', '2,0'])
    expect(invalidCells(row('CAT'), dict, 2).size).toBe(0)
  })

  it('respects the shortest-word rule', () => {
    expect(invalidCells(row('AT'), dict, 2).size).toBe(0)
    expect(invalidCells(row('AT'), dict, 3).size).toBe(2)
  })

  it('accepts house words', () => {
    expect(invalidCells(row('MAYA'), dict, 2, ['maya']).size).toBe(0)
  })

  it('only marks the bad word in a crossword', () => {
    // CAT across with X under the T: TX down is invalid, CAT is fine.
    const grid = [...row('CAT'), { id: 99, letter: 'X', x: 2, y: 1 }]
    expect([...invalidCells(grid, dict, 2)].sort()).toEqual(['2,0', '2,1'])
  })
})

describe('checkGrid', () => {
  it('lists bad words and finds loose tiles', () => {
    const grid = [...row('CAT'), ...row('XZ', 2)]
    const c = checkGrid(grid, dict, 2)
    expect(c.badWords).toEqual(['XZ'])
    expect(c.connected).toBe(false)
    expect(checkGrid(row('CAT'), dict, 2)).toMatchObject({ badWords: [], connected: true })
  })

  it('isConnected', () => {
    expect(isConnected([])).toBe(true)
    expect(isConnected([...row('CAT'), { id: 99, letter: 'O', x: 2, y: 1 }])).toBe(true)
    expect(isConnected([...row('CAT'), { id: 99, letter: 'O', x: 4, y: 0 }])).toBe(false)
  })
})
