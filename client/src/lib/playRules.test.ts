import { describe, expect, it } from 'vitest'
import type { PlayerDto, RoomSnapshotDto, RoundResultsDto } from './contracts'
import { heldTargets, heldTile, playRules, roundEndSound, type Held } from './playRules'

const player = (id: number, over: Partial<PlayerDto> = {}): PlayerDto => ({
  id, name: `P${id}`, isVip: id === 1, isBot: false, connected: true, status: 'Active', rackCount: 0, gridCount: 0, ...over,
})

const snapshot = (over: Partial<RoomSnapshotDto> = {}): RoomSnapshotDto => ({
  code: 'BCDF', mode: 'Classic', phase: 'Playing', settings: {},
  you: { playerId: 1, role: 'Player', isVip: true },
  players: [player(1), player(2)], game: null, results: null, serverNowUtc: '2026-01-01T12:00:00Z',
  ...over,
})

describe('playRules', () => {
  it('is DRAW! while the pool covers every active player, then DONE!', () => {
    expect(playRules(snapshot(), 2).primary).toBe('DRAW!')
    expect(playRules(snapshot(), 1).primary).toBe('DONE!')
    // An eliminated player no longer counts.
    expect(playRules(snapshot({ players: [player(1), player(2, { status: 'Eliminated' })] }), 1).primary).toBe('DRAW!')
  })

  it('knows when I am out of the round', () => {
    expect(playRules(snapshot(), 2).out).toBe(false)
    expect(playRules(snapshot({ players: [player(1, { status: 'Eliminated' }), player(2)] }), 2).out).toBe(true)
    expect(playRules(snapshot({ players: [player(1, { status: 'Removed' }), player(2)] }), 2).out).toBe(true)
    expect(playRules(snapshot({ players: [player(1, { status: 'Waiting' }), player(2)] }), 2).out).toBe(false)
  })

  it('is always DONE! in Solo and Co-op', () => {
    expect(playRules(snapshot({ mode: 'Solo' }), 100).primary).toBe('DONE!')
    expect(playRules(snapshot({ settings: { coop: true } }), 100).primary).toBe('DONE!')
  })

  it('treats Solo and Solitaire as one-player', () => {
    expect(playRules(snapshot({ mode: 'Solo' }), 0).onePlayer).toBe(true)
    expect(playRules(snapshot({ mode: 'Solitaire' }), 0).onePlayer).toBe(true)
    expect(playRules(snapshot(), 0).onePlayer).toBe(false)
  })

  it('counts tiles left on active teammates’ racks only', () => {
    const players = [
      player(1, { team: 1 }), player(2, { team: 1, rackCount: 3 }), player(3, { team: 2, rackCount: 5 }),
      player(4, { team: 1, rackCount: 4, status: 'Removed' }),
    ]
    const r = playRules(snapshot({ players }), 10)
    expect(r.myTeam).toBe(1)
    expect(r.teammatesLeft).toBe(3)
  })

  it('waits for everyone in Co-op, and for nobody without teams', () => {
    const players = [player(1), player(2, { rackCount: 2 }), player(3, { rackCount: 4 })]
    expect(playRules(snapshot({ players, settings: { coop: true } }), 0).teammatesLeft).toBe(6)
    expect(playRules(snapshot({ players }), 0).teammatesLeft).toBe(0)
  })
})

describe('heldTile', () => {
  const tiles = [{ id: 1, letter: 'A' }, { id: 2, letter: 'B' }, { id: 3, letter: 'C' }]
  it('is nothing when nothing is selected or dragged', () => {
    expect(heldTile(null, null, tiles)).toBeNull()
  })
  it('is the selected tile, picked up by a tap', () => {
    expect(heldTile({ tileId: 2, from: 'rack' }, null, tiles)).toEqual({ from: 'rack', letter: 'B', word: false, by: 'tap' })
  })
  it('is a word when a long press picked one up, tapped or dragged', () => {
    const sel = { tileId: 1, from: 'grid' as const, word: [1, 3] }
    expect(heldTile(sel, null, tiles)?.word).toBe(true)
    expect(heldTile(sel, { tileId: 1, letter: 'A', from: 'grid' }, tiles)).toEqual({ from: 'grid', letter: 'A', word: true, by: 'drag' })
  })
  it('ignores a selected tile that has gone', () => {
    expect(heldTile({ tileId: 9, from: 'rack' }, null, tiles)).toBeNull()
  })
})

describe('heldTargets', () => {
  const held = (over: Partial<Held> = {}): Held => ({ from: 'rack', letter: 'Q', word: false, by: 'tap', ...over })
  const o = { poolCount: 10, oneForOne: false, sharedGrid: false }
  it('lights nothing when nothing is held', () => {
    expect(heldTargets(null, o)).toEqual({ swap: false, rack: false })
  })
  it('lights SWAP for one tile while the pool can pay for it', () => {
    expect(heldTargets(held(), o).swap).toBe(true)
    expect(heldTargets(held(), { ...o, poolCount: 2 }).swap).toBe(false)
    expect(heldTargets(held(), { ...o, poolCount: 1, oneForOne: true }).swap).toBe(true)
  })
  it('never lights SWAP for a word', () => {
    expect(heldTargets(held({ from: 'grid', word: true }), o)).toEqual({ swap: false, rack: true })
  })
  it('on a shared grid, lights SWAP only for rack tiles', () => {
    expect(heldTargets(held({ from: 'grid' }), { ...o, sharedGrid: true })).toEqual({ swap: false, rack: true })
    expect(heldTargets(held(), { ...o, sharedGrid: true }).swap).toBe(true)
  })
  it('lights the rack only for placed tiles', () => {
    expect(heldTargets(held(), o).rack).toBe(false)
    expect(heldTargets(held({ from: 'grid' }), o).rack).toBe(true)
  })
})

describe('roundEndSound', () => {
  const results = (over: Partial<RoundResultsDto> = {}): RoundResultsDto => ({
    round: 1, winnerPlayerId: 1, winnerName: 'P1', winningGrid: [], winningWords: [], tilesRemaining: [],
    longestWord: null, fastestDraw: null, elapsedSeconds: 60, ...over,
  })

  it('cheers for the winner and says "aww" to everyone else', () => {
    expect(roundEndSound(results(), snapshot())).toBe('win')
    expect(roundEndSound(results({ winnerPlayerId: 2 }), snapshot())).toBe('lose')
    expect(roundEndSound(results({ winnerPlayerId: null }), snapshot())).toBe('lose')
  })

  it('cheers for the whole winning team', () => {
    const snap = snapshot({ players: [player(1, { team: 2 }), player(2, { team: 2 }), player(3, { team: 1 })] })
    expect(roundEndSound(results({ winnerPlayerId: 2, winnerTeam: 2 }), snap)).toBe('win')
    expect(roundEndSound(results({ winnerPlayerId: 3, winnerTeam: 1 }), snap)).toBe('lose')
  })

  it('Co-op wins together; the TV cheers for any winner', () => {
    const coop = { tilesTotal: 50, tilesScored: 50, completed: true, secondsLeft: 30, stars: 3 }
    expect(roundEndSound(results({ winnerPlayerId: null, coop }), snapshot())).toBe('win')
    expect(roundEndSound(results({ winnerPlayerId: null, coop: { ...coop, completed: false } }), snapshot())).toBe('lose')
    const tv = snapshot({ you: { playerId: null, role: 'Host', isVip: false } })
    expect(roundEndSound(results({ winnerPlayerId: 2 }), tv)).toBe('win')
  })
})
