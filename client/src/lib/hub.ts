import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import type {
  CreateRoomResult, GameModeKind, JoinRoomResult, PingKind, RoomRole, RoomSettingsDto, ServerEvents, TileMoveDto,
} from './contracts'

/** Typed wrapper around the SignalR hub (contract: DESIGN.md §8.5). */
export class GameConnection {
  readonly hub: HubConnection

  constructor(url = '/hub') {
    this.hub = new HubConnectionBuilder()
      .withUrl(url)
      .withAutomaticReconnect([0, 1000, 2000, 5000, 10000, 10000, 15000, 15000])
      .configureLogging(LogLevel.Warning)
      .build()
  }

  get connected() { return this.hub.state === HubConnectionState.Connected }

  private starting: Promise<void> | null = null

  /** Starts the connection, or waits for an in-flight start. */
  async start() {
    if (this.hub.state === HubConnectionState.Connected) return
    if (this.hub.state === HubConnectionState.Disconnected) this.starting = this.hub.start()
    await this.starting
  }

  stop() { return this.hub.stop() }

  on<K extends keyof ServerEvents>(event: K, handler: (payload: ServerEvents[K]) => void): () => void {
    this.hub.on(event, handler)
    return () => this.hub.off(event, handler)
  }

  createRoom = (mode: GameModeKind, settings: RoomSettingsDto) =>
    this.invoke<CreateRoomResult>('CreateRoom', mode, settings)
  joinRoom = (code: string, name: string, role: RoomRole, playerToken: string | null) =>
    this.invoke<JoinRoomResult>('JoinRoom', code, name, role, playerToken)
  startRound = () => this.invoke<void>('StartRound')
  updateSettings = (settings: RoomSettingsDto) => this.invoke<void>('UpdateSettings', settings)
  kick = (playerId: number) => this.invoke<void>('Kick', playerId)
  setTeam = (playerId: number, team: number) => this.invoke<void>('SetTeam', playerId, team)
  balanceTeams = () => this.invoke<void>('BalanceTeams')
  ping = (kind: PingKind, cell: { x: number; y: number } | null) => this.invoke<void>('Ping', kind, cell)
  leaveRoom = () => this.invoke<void>('LeaveRoom')
  /** The TV only: closes the room for everyone in it. */
  closeRoom = () => this.invoke<void>('CloseRoom')
  /** The TV only: ends the round now, with no winner. */
  endRound = () => this.invoke<void>('EndRound')

  placeTile = (id: string, tileId: number, x: number, y: number) => this.invoke<void>('PlaceTile', id, tileId, x, y)
  moveTile = (id: string, tileId: number, x: number, y: number) => this.invoke<void>('MoveTile', id, tileId, x, y)
  returnTile = (id: string, tileId: number) => this.invoke<void>('ReturnTile', id, tileId)
  moveTiles = (id: string, moves: TileMoveDto[]) => this.invoke<void>('MoveTiles', id, moves)
  draw = (id: string) => this.invoke<void>('Draw', id)
  swap = (id: string, tileId: number) => this.invoke<void>('Swap', id, tileId)
  done = (id: string) => this.invoke<void>('Done', id)

  private async invoke<T>(method: string, ...args: unknown[]): Promise<T> {
    try {
      return await this.hub.invoke<T>(method, ...args)
    } catch (e) {
      throw new Error(hubErrorMessage(e))
    }
  }
}

/** SignalR wraps HubException messages; pull out the part meant for people. */
export function hubErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  const marker = 'HubException: '
  const i = raw.indexOf(marker)
  if (i >= 0) return raw.slice(i + marker.length)
  if (/connection/i.test(raw)) return "Can't reach the game server. Check your connection."
  return 'Something went wrong. Please try again.'
}
