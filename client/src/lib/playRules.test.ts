import { describe, expect, it } from 'vitest'
import type { PlayerDto, RoomSnapshotDto } from './contracts'
import { playRules } from './playRules'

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
