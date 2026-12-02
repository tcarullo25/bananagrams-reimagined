import { emptyBoard, type Board, type PendingAction } from './board'
import type {
  ActionRejectedDto, GridChangedDto, OwnerGridDto, PlayerDto, RoomSnapshotDto, RoundResultsDto, ScoreboardDto, TileDto,
} from './contracts'

export interface RoomState {
  snapshot: RoomSnapshotDto | null
  server: Board
  gridVersion: number
  pending: PendingAction[]
  poolCount: number
  results: RoundResultsDto | null
  /** serverNow - clientNow, in ms. Add to Date.now() to estimate server time. */
  clockOffsetMs: number
  /** Pending Done or Draw (not optimistic: we wait for the server). */
  doneActionId: string | null
  /** When my invalid-Done freeze ends (ISO), if frozen. */
  frozenUntilUtc: string | null
  /** The tile whose move was just refused; `n` changes on every refusal so it can replay a shake. */
  shake: { tileId: number; n: number } | null
  /** TV / spectators: every player's grid, by player id. */
  tvGrids: Record<number, OwnerGridDto>
  /** Party: points across rounds. */
  scoreboard: ScoreboardDto | null
  /** Who drew last (`n` changes every Draw), for the TV spotlight. */
  lastDraw: { playerId: number; n: number } | null
  /** Teams: a teammate's "Look here" (`n` changes each time). */
  lookHere: { x: number; y: number; from: string; n: number } | null
}

export const initialRoomState: RoomState = {
  snapshot: null,
  server: emptyBoard,
  gridVersion: -1,
  pending: [],
  poolCount: 0,
  results: null,
  clockOffsetMs: 0,
  doneActionId: null,
  frozenUntilUtc: null,
  shake: null,
  tvGrids: {},
  scoreboard: null,
  lastDraw: null,
  lookHere: null,
}

export type RoomEvent =
  | { type: 'snapshot'; snapshot: RoomSnapshotDto; newRound: boolean; receivedAt: number }
  | { type: 'rack'; rack: TileDto[] }
  | { type: 'grid'; grid: GridChangedDto }
  | { type: 'pool'; poolCount: number }
  | { type: 'pending'; action: PendingAction }
  | { type: 'done-sent'; id: string }
  | { type: 'ack'; id: string }
  | { type: 'rejected'; rejection: ActionRejectedDto }
  | { type: 'dropped'; id: string }
  | { type: 'ended'; results: RoundResultsDto }
  | { type: 'players'; players: PlayerDto[] }
  | { type: 'frozen'; playerId: number; untilUtc: string | null }
  | { type: 'tvGrid'; grid: OwnerGridDto }
  | { type: 'scoreboard'; scoreboard: ScoreboardDto }
  | { type: 'drew'; playerId: number }
  | { type: 'lookHere'; x: number; y: number; from: string }
  | { type: 'reset' }

export function roomReducer(state: RoomState, e: RoomEvent): RoomState {
  switch (e.type) {
    case 'snapshot': {
      const g = e.snapshot.game
      return {
        ...state,
        snapshot: e.snapshot,
        server: g ? { rack: g.yourRack ?? [], grid: g.yourGrid ?? [] } : emptyBoard,
        gridVersion: g?.yourGridVersion ?? -1,
        poolCount: g?.poolCount ?? 0,
        results: e.snapshot.results,
        clockOffsetMs: Date.parse(e.snapshot.serverNowUtc) - e.receivedAt,
        pending: e.newRound ? [] : state.pending,
        doneActionId: e.newRound ? null : state.doneActionId,
        frozenUntilUtc: g?.frozenUntilUtc ?? null,
        tvGrids: e.snapshot.grids ? Object.fromEntries(e.snapshot.grids.map((x) => [x.playerId, x])) : state.tvGrids,
        scoreboard: e.snapshot.scoreboard ?? state.scoreboard,
        lastDraw: e.newRound ? null : state.lastDraw,
      }
    }
    case 'rack':
      return { ...state, server: { ...state.server, rack: e.rack } }
    case 'grid':
      if (e.grid.version < state.gridVersion) return state
      return { ...state, server: { ...state.server, grid: e.grid.tiles }, gridVersion: e.grid.version }
    case 'pool':
      return { ...state, poolCount: e.poolCount }
    case 'pending':
      return { ...state, pending: [...state.pending, e.action] }
    case 'done-sent':
      return { ...state, doneActionId: e.id }
    case 'ack':
    case 'dropped':
      return {
        ...state,
        pending: state.pending.filter((p) => p.id !== e.id),
        doneActionId: state.doneActionId === e.id ? null : state.doneActionId,
      }
    case 'rejected': {
      const id = e.rejection.clientActionId
      const refused = state.pending.find((p) => p.id === id)?.action
      const tileId = refused && (refused.kind === 'moveMany' ? refused.moves[0]?.tileId : refused.tileId)
      return {
        ...state,
        shake: tileId === undefined ? state.shake : { tileId, n: (state.shake?.n ?? 0) + 1 },
        pending: state.pending.filter((p) => p.id !== id),
        doneActionId: state.doneActionId === id ? null : state.doneActionId,
      }
    }
    case 'ended':
      return {
        ...state,
        results: e.results,
        snapshot: state.snapshot && { ...state.snapshot, phase: 'Ended', results: e.results },
      }
    case 'players':
      return state.snapshot ? { ...state, snapshot: { ...state.snapshot, players: e.players } } : state
    case 'frozen':
      if (state.snapshot?.you.playerId !== e.playerId) return state
      return { ...state, frozenUntilUtc: e.untilUtc }
    case 'tvGrid': {
      const cur = state.tvGrids[e.grid.playerId]
      if (cur && cur.version > e.grid.version) return state
      return { ...state, tvGrids: { ...state.tvGrids, [e.grid.playerId]: e.grid } }
    }
    case 'scoreboard':
      return { ...state, scoreboard: e.scoreboard }
    case 'lookHere':
      return { ...state, lookHere: { x: e.x, y: e.y, from: e.from, n: (state.lookHere?.n ?? 0) + 1 } }
    case 'drew':
      return { ...state, lastDraw: { playerId: e.playerId, n: (state.lastDraw?.n ?? 0) + 1 } }
    case 'reset':
      return initialRoomState
  }
}
