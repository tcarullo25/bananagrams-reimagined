import { describe, expect, it } from 'vitest'
import { defaultPool, isBigGroup, leaders, maxHand, maxPool, maxTiles, shortList } from './roomSize'

describe('roomSize', () => {
  it('uses one 144-tile set per 8 players', () => {
    expect(maxTiles(8)).toBe(144)
    expect(maxTiles(9)).toBe(288)
    expect(maxTiles(30)).toBe(576)
    expect(isBigGroup(8)).toBe(false)
    expect(isBigGroup(9)).toBe(true)
  })

  it('locks the hand to what the tiles can deal', () => {
    expect(maxHand(2)).toBe(30)
    expect(maxHand(8)).toBe(18)
    expect(maxHand(30)).toBe(19)
  })

  it('gives a big group a pool for about 7 DRAWs, a small room every tile left', () => {
    expect(defaultPool(4, 21)).toBe(144 - 84)
    expect(defaultPool(30, 11)).toBe(210)
    expect(maxPool(30, 11)).toBe(576 - 330)
  })
})

describe('leaders', () => {
  const p = (id: number, rackCount: number) => ({ id, rackCount })

  it('keeps everyone when they fit', () => {
    const all = [p(1, 5), p(2, 3)]
    expect(leaders(all, 8)).toBe(all)
  })

  it('picks the fewest tiles left, in seat order', () => {
    expect(leaders([p(1, 9), p(2, 2), p(3, 5), p(4, 1)], 2).map((x) => x.id)).toEqual([2, 4])
  })

  it('keeps whoever is already shown on a tie', () => {
    const all = [p(1, 4), p(2, 4), p(3, 1)]
    expect(leaders(all, 2).map((x) => x.id)).toEqual([1, 3])
    expect(leaders(all, 2, [2, 3]).map((x) => x.id)).toEqual([2, 3])
  })
})

describe('tileCounts', () => {
  it('holds a picked hand and pool within what the room can deal', async () => {
    const { defaultSetup, tileCounts } = await import('./setupSettings')
    const s = { ...defaultSetup('online'), handSize: 30, poolSize: 400 }
    expect(tileCounts(s, 'online', 30)).toEqual({ minHand: 7, handMax: 19, hand: 19, poolMax: 6, pool: 6 })
    expect(tileCounts(defaultSetup('online'), 'online', 12)).toMatchObject({ hand: 11, pool: 84 })
  })
})

describe('shortList', () => {
  const rows = Array.from({ length: 30 }, (_, i) => i + 1)

  it('keeps short lists whole', () => {
    expect(shortList([1, 2], 8)).toEqual({ rows: [{ row: 1, rank: 1 }, { row: 2, rank: 2 }], more: 0 })
  })

  it('cuts to the top rows and counts the rest', () => {
    const r = shortList(rows, 8)
    expect(r.rows.map((x) => x.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(r.more).toBe(22)
  })

  it('keeps your own row, with its rank, when it fell below the cut', () => {
    const r = shortList(rows, 8, (n) => n === 20)
    expect(r.rows.map((x) => x.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 20])
    expect(r.more).toBe(22)
    expect(shortList(rows, 8, (n) => n === 3).rows.map((x) => x.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
})
