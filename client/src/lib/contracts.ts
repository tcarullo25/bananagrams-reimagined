// Hand-maintained mirror of src/TileParty.Server/Contracts/Contracts.cs. Keep both in sync.

/** Party = Classic rules + a TV host and points across rounds. */
export type GameModeKind = 'Solo' | 'Classic' | 'Party'
export type RoomRole = 'Player' | 'Host' | 'Spectator'
export type RoomPhase = 'Lobby' | 'Playing' | 'Ended'

export interface RoomSettingsDto {
  handSize?: number | null
  tileSet?: 'Standard' | 'Double'
  /** Tiles left in the pool after dealing (0–200). Omit for the standard 144-tile set. */
  poolSize?: number | null
  donePenalty?: 'PartyFreeze' | 'Strict'
  freezeSeconds?: number
  familyFilter?: boolean
  /** Shortest allowed word: 2 or 3 (server default 3). */
  minWordLength?: number
  /** Only honored when the server runs with TileParty:AllowTestTiles=true. */
  testTiles?: string | null
  /** Classic only: computer opponents (0–3). */
  cpuOpponents?: number
  cpuDifficulty?: CpuDifficulty
  /** 0 = everyone for themselves; 2–4 = teams sharing a grid per team. */
  teamCount?: number
  /** Party only: first to this many points wins the match (5–30, default 10). */
  pointsToWin?: number
}

export type CpuDifficulty = 'Easy' | 'Medium' | 'Hard'

export interface CreateRoomResult { code: string }
export interface JoinRoomResult { playerToken: string; playerId: number | null }

export interface TileDto { id: number; letter: string }
export interface PlacedTileDto { id: number; letter: string; x: number; y: number }
export interface CellDto { x: number; y: number }
export interface TileMoveDto { tileId: number; x: number; y: number }

export interface PlayerDto {
  id: number
  name: string
  isVip: boolean
  isBot: boolean
  connected: boolean
  status: 'Waiting' | 'Active' | 'Eliminated' | 'Removed'
  rackCount: number
  gridCount: number
  frozenUntilUtc?: string | null
  /** Team number (1–4) when teams are on. */
  team?: number | null
}

export type PingKind = 'NeedVowel' | 'NeedConsonant' | 'Stuck' | 'LookHere'
export interface TeamPingDto { fromPlayerId: number; fromName: string; kind: PingKind; cell: CellDto | null }

/** A player's grid: only the TV host and spectators receive these. */
export interface OwnerGridDto { playerId: number; version: number; tiles: PlacedTileDto[] }
export interface ScoreDto { playerId: number; name: string; points: number; lastRound: number }
export interface ScoreboardDto { scores: ScoreDto[]; pointsToWin: number; matchWinnerId: number | null; matchWinnerName: string | null }

export interface YouDto { playerId: number | null; role: RoomRole; isVip: boolean }

export interface GameDto {
  round: number
  startedAtUtc: string
  poolCount: number
  yourRack: TileDto[] | null
  yourGrid: PlacedTileDto[] | null
  yourGridVersion: number
  frozenUntilUtc: string | null
}

export interface WordDto { text: string; direction: 'Across' | 'Down'; cells: CellDto[] }
export interface TilesRemainingDto { playerId: number; name: string; tiles: number }
export interface LongestWordDto { word: string; playerId: number | null; name: string | null }
export interface FastestDrawDto { playerId: number; name: string; seconds: number }

export interface RoundResultsDto {
  round: number
  winnerPlayerId: number | null
  winnerName: string | null
  winningGrid: PlacedTileDto[]
  winningWords: WordDto[]
  tilesRemaining: TilesRemainingDto[]
  longestWord: LongestWordDto | null
  fastestDraw: FastestDrawDto | null
  elapsedSeconds: number
  /** Teams: the winning team number. */
  winnerTeam?: number | null
}

export interface RoomSnapshotDto {
  code: string
  mode: GameModeKind
  phase: RoomPhase
  settings: RoomSettingsDto
  you: YouDto
  players: PlayerDto[]
  game: GameDto | null
  results: RoundResultsDto | null
  serverNowUtc: string
  grids?: OwnerGridDto[] | null
  scoreboard?: ScoreboardDto | null
}

export interface GridChangedDto { ownerId: number; version: number; tiles: PlacedTileDto[] }
export interface ActionRejectedDto {
  clientActionId: string
  reasonCode: string
  invalidWords: string[]
  isConnected: boolean | null
}
export interface PoolEventDto { byPlayerId: number; poolCount: number }

/** Server → client events and their payloads. */
export interface ServerEvents {
  RoomSnapshot: RoomSnapshotDto
  RoundStarted: RoomSnapshotDto
  RackChanged: TileDto[]
  GridChanged: GridChangedDto
  ActionAck: string
  ActionRejected: ActionRejectedDto
  DrawHappened: PoolEventDto
  SwapHappened: PoolEventDto
  PlayerFrozen: { playerId: number; untilUtc: string; invalidWords: string[] }
  PlayerUnfrozen: number
  RoundEnded: RoundResultsDto
  PlayersChanged: PlayerDto[]
  Kicked: string
  TvGrid: OwnerGridDto
  Scoreboard: ScoreboardDto
  TeamPing: TeamPingDto
}
