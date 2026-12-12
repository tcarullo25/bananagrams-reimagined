import { describe, expect, it } from 'vitest'
import type { RoomSnapshotDto } from './contracts'
import { gridOf, initialRoomState, patchGrid, roomReducer, withCounts } from './roomState'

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

describe('withCounts', () => {
  const p = (id: number) => ({ id, name: `P${id}`, isVip: false, isBot: false, connected: true, status: 'Active' as const, rackCount: 11, gridCount: 0 })

  it('updates only the players in the triples, and ignores ids it does not know', () => {
    const players = [p(1), p(2), p(3)]
    const out = withCounts(players, [2, 9, 2, 3, 8, 3, 99, 1, 1])
    expect(out.map((x) => [x.id, x.rackCount, x.gridCount])).toEqual([[1, 11, 0], [2, 9, 2], [3, 8, 3]])
    expect(out[0]).toBe(players[0])
  })
})

describe('patchGrid', () => {
  const t = (id: number, x: number, y: number, letter = 'A') => ({ id, letter, x, y })

  it('adds, moves and removes tiles, in the server order', () => {
    const grid = [t(1, 0, 0), t(2, 1, 0), t(3, 0, 1)]
    const out = patchGrid(grid, { tiles: [t(4, 5, -1), t(2, 2, 1)], removed: [3] })
    expect(out).toEqual([t(4, 5, -1), t(1, 0, 0), t(2, 2, 1)])
  })

  it('removing a tile that is already gone is harmless', () => {
    expect(patchGrid([t(1, 0, 0)], { tiles: [], removed: [7] })).toEqual([t(1, 0, 0)])
  })
})

describe('gridOf', () => {
  it("finds a team's grid under any member's id, newest first", () => {
    const g = (playerId: number, version: number) => ({ playerId, version, tiles: [] })
    expect(gridOf({ 3: g(3, 4), 5: g(5, 9) }, [1, 3, 5])?.version).toBe(9)
    expect(gridOf({}, [1])).toBeUndefined()
  })
})

describe('tvGridPatch', () => {
  it("applies a patch to the TV's copy of a grid and ignores an older one", () => {
    const tile = (id: number, x: number) => ({ id, letter: 'A', x, y: 0 })
    let s = roomReducer(initialRoomState, { type: 'tvGrid', grid: { playerId: 2, version: 3, tiles: [tile(1, 0), tile(2, 1)] } })
    s = roomReducer(s, { type: 'tvGridPatch', patch: { playerId: 2, version: 4, tiles: [tile(3, 2)], removed: [1] } })
    expect(s.tvGrids[2]).toEqual({ playerId: 2, version: 4, tiles: [tile(2, 1), tile(3, 2)] })
    expect(roomReducer(s, { type: 'tvGridPatch', patch: { playerId: 2, version: 2, tiles: [], removed: [2] } })).toBe(s)
  })
})
