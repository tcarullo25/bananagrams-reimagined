import { describe, expect, it } from 'vitest'
import type { RoomSnapshotDto } from './contracts'
import { initialRoomState, roomReducer } from './roomState'

const snapshot = (over: Partial<RoomSnapshotDto> = {}): RoomSnapshotDto => ({
  code: 'BCDF', mode: 'Solo', phase: 'Playing', settings: {},
  you: { playerId: 1, role: 'Player', isVip: true },
  players: [], results: null, serverNowUtc: '2026-01-01T12:00:10Z',
  game: {
    round: 1, startedAtUtc: '2026-01-01T12:00:00Z', poolCount: 123, frozenUntilUtc: null,
    yourRack: [{ id: 1, letter: 'A' }], yourGrid: [], yourGridVersion: 0,
  },
  ...over,
})

describe('roomReducer', () => {
  it('loads a snapshot and computes clock offset', () => {
    const s = roomReducer(initialRoomState, {
      type: 'snapshot', snapshot: snapshot(), newRound: true, receivedAt: Date.parse('2026-01-01T12:00:08Z'),
    })
    expect(s.server.rack).toHaveLength(1)
    expect(s.poolCount).toBe(123)
    expect(s.clockOffsetMs).toBe(2000)
  })

  it('drops pending actions on ack and on rejection', () => {
    let s = roomReducer(initialRoomState, { type: 'pending', action: { id: 'a', action: { kind: 'return', tileId: 1 } } })
    s = roomReducer(s, { type: 'pending', action: { id: 'b', action: { kind: 'return', tileId: 2 } } })
    s = roomReducer(s, { type: 'ack', id: 'a' })
    expect(s.pending.map((p) => p.id)).toEqual(['b'])
    s = roomReducer(s, { type: 'rejected', rejection: { clientActionId: 'b', reasonCode: 'X', invalidWords: [], isConnected: null } })
    expect(s.pending).toEqual([])
  })

  it('remembers which tile was refused so it can shake', () => {
    let s = roomReducer(initialRoomState, { type: 'pending', action: { id: 'a', action: { kind: 'place', tileId: 7, x: 0, y: 0 } } })
    s = roomReducer(s, { type: 'rejected', rejection: { clientActionId: 'a', reasonCode: 'CellOccupied', invalidWords: [], isConnected: null } })
    expect(s.shake).toEqual({ tileId: 7, n: 1 })
    s = roomReducer(s, { type: 'pending', action: { id: 'b', action: { kind: 'place', tileId: 7, x: 0, y: 0 } } })
    s = roomReducer(s, { type: 'rejected', rejection: { clientActionId: 'b', reasonCode: 'CellOccupied', invalidWords: [], isConnected: null } })
    expect(s.shake).toEqual({ tileId: 7, n: 2 })
  })

  it('keeps the newest TV grid per player and tracks the last drawer', () => {
    let s = roomReducer(initialRoomState, { type: 'tvGrid', grid: { playerId: 2, version: 3, tiles: [{ id: 1, letter: 'A', x: 0, y: 0 }] } })
    s = roomReducer(s, { type: 'tvGrid', grid: { playerId: 2, version: 2, tiles: [] } })
    expect(s.tvGrids[2].tiles).toHaveLength(1)
    s = roomReducer(s, { type: 'drew', playerId: 2 })
    s = roomReducer(s, { type: 'drew', playerId: 2 })
    expect(s.lastDraw).toEqual({ playerId: 2, n: 2 })
  })

  it('ignores out-of-date grid updates', () => {
    let s = roomReducer(initialRoomState, { type: 'grid', grid: { ownerId: 1, version: 5, tiles: [{ id: 1, letter: 'A', x: 0, y: 0 }] } })
    s = roomReducer(s, { type: 'grid', grid: { ownerId: 1, version: 4, tiles: [] } })
    expect(s.server.grid).toHaveLength(1)
  })

  it('a new round clears pending actions and old results', () => {
    let s = roomReducer(initialRoomState, { type: 'pending', action: { id: 'a', action: { kind: 'return', tileId: 1 } } })
    s = roomReducer(s, { type: 'snapshot', snapshot: snapshot(), newRound: true, receivedAt: 0 })
    expect(s.pending).toEqual([])
    expect(s.results).toBeNull()
  })

  it('a reconnect snapshot keeps pending actions', () => {
    let s = roomReducer(initialRoomState, { type: 'pending', action: { id: 'a', action: { kind: 'return', tileId: 1 } } })
    s = roomReducer(s, { type: 'snapshot', snapshot: snapshot(), newRound: false, receivedAt: 0 })
    expect(s.pending).toHaveLength(1)
  })

  it('tracks live player counts and my own freeze', () => {
    let s = roomReducer(initialRoomState, { type: 'snapshot', snapshot: snapshot(), newRound: true, receivedAt: 0 })
    s = roomReducer(s, { type: 'players', players: [{ id: 2, name: 'Ada', isVip: false, isBot: true, connected: true, status: 'Active', rackCount: 3, gridCount: 30 }] })
    expect(s.snapshot!.players[0].rackCount).toBe(3)
    s = roomReducer(s, { type: 'frozen', playerId: 2, untilUtc: '2026-01-01T12:01:00Z' })
    expect(s.frozenUntilUtc).toBeNull() // someone else
    s = roomReducer(s, { type: 'frozen', playerId: 1, untilUtc: '2026-01-01T12:01:00Z' })
    expect(s.frozenUntilUtc).toBe('2026-01-01T12:01:00Z')
    s = roomReducer(s, { type: 'frozen', playerId: 1, untilUtc: null })
    expect(s.frozenUntilUtc).toBeNull()
  })
})
