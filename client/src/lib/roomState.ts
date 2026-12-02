import { emptyBoard, type Board, type PendingAction } from './board'
import type {
  ActionRejectedDto, GridChangedDto, RoomSnapshotDto, RoundResultsDto, TileDto,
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
  doneActionId: string | null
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
      return {
        ...state,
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
    case 'reset':
      return initialRoomState
  }
}
