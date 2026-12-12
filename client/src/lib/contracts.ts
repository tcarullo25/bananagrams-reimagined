// Hand-maintained mirror of src/TileParty.Server/Contracts/Contracts.cs. Keep both in sync.

/** Party = Classic rules + a TV host and points across rounds. */
/** Solitaire = Classic rules for one player, scored for the leaderboard. */
export type GameModeKind = 'Solo' | 'Classic' | 'Party' | 'Solitaire'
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
  /** Underline invalid words live (a hint; the server decides). */
  assist?: boolean
  /** Up to 50 extra words allowed in this room. */
  houseWords?: string[]
  /** Shortest allowed word: 2 or 3 (server default 3). */
  minWordLength?: number
  /** Only honored when the server runs with TileParty:AllowTestTiles=true. */
  testTiles?: string | null
  /** Testing only: a fixed deal. */
  testSeed?: number | null
  /** Classic only: computer opponents (0–3). */
  cpuOpponents?: number
  cpuDifficulty?: CpuDifficulty
  /** Co-op "Build Together": one shared grid and pool against the clock. */
  coop?: boolean
  coopDifficulty?: CoopDifficulty
  /** Co-op timer override in minutes (2–10); omit for the difficulty's default. */
  coopMinutes?: number | null
  /** 0 = everyone for themselves; 2–4 = teams sharing a grid per team. */
  teamCount?: number
  /** Party only: first to this many points wins the match (5–30, default 10). */
  pointsToWin?: number
  /** Theme Race: a theme id (GET /api/themes), 'surprise' for a new one each round, or null for no theme. */
  theme?: string | null
  /** Theme Race: distinct theme words a grid needs (1–5, default 3). */
  themeWords?: number
  themeGate?: ThemeGate
}

/** When Theme Race asks for theme words: to finish only, or for every DRAW too. */
export type ThemeGate = 'Done' | 'DrawAndDone'
export const SURPRISE_THEME = 'surprise'
/** Theme Race: the round's theme and every word that counts (plurals included). */
export interface RoundThemeDto { id: string; name: string; blurb: string; wordsNeeded: number; gate: ThemeGate; words: string[] }
/** GET /api/themes */
export interface ThemeSummaryDto { id: string; name: string; blurb: string; wordCount: number; examples: string[] }
/** Theme Race results: one player's theme words (teammates share their team's). */
export interface ThemeWordsDto { playerId: number; name: string; words: string[] }

export type CpuDifficulty = 'Easy' | 'Medium' | 'Hard'
export type CoopDifficulty = 'Chill' | 'Normal' | 'Spicy'
/** Mirrors the server's CoopPreset. */
export const COOP_PRESETS: Record<CoopDifficulty, { base: number; perPlayer: number; minutes: number }> = {
  Chill: { base: 30, perPlayer: 8, minutes: 7 },
  Normal: { base: 40, perPlayer: 10, minutes: 5 },
  Spicy: { base: 50, perPlayer: 12, minutes: 4 },
}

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
  /** Theme Race: distinct theme words on this player's grid. */
  themeWords?: number | null
}

export type PingKind = 'NeedVowel' | 'NeedConsonant' | 'Stuck' | 'LookHere'
export interface TeamPingDto { fromPlayerId: number; fromName: string; kind: PingKind; cell: CellDto | null }

/** A player's grid: only the TV host and spectators receive these. */
export interface OwnerGridDto { playerId: number; version: number; tiles: PlacedTileDto[] }
/** The TV's GridPatched: what changed in the grid it holds under this player's id. */
export interface TvGridPatchedDto { playerId: number; version: number; tiles: PlacedTileDto[]; removed: number[] }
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
  /** Co-op: when the timer runs out. */
  endsAtUtc?: string | null
  /** Theme Race: this round's theme. */
  theme?: RoundThemeDto | null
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
  coop?: CoopResultDto | null
  solitaire?: SolitaireResultDto | null
  /** Theme Race: every player's theme words, most first. */
  themeWords?: ThemeWordsDto[] | null
}

/**
 * Solitaire: score = speed × word multiplier − penalties (see SolitaireScore on the server), its parts,
 * and where it ranks (rank 0 = not ranked). wordBonus = speedPoints × (wordMultiplier − 1).
 */
export interface SolitaireResultDto {
  score: number; speedPoints: number; averageWordLength: number; wordMultiplier: number; wordBonus: number
  swapPenalty: number; badDonePenalty: number
  swaps: number; badDones: number; weekRank: number; allTimeRank: number; entryId: string
}

export interface LeaderboardRowDto {
  rank: number; id: string; name: string; score: number; seconds: number; words: number
  longestWord: string | null; swaps: number; badDones: number; atUtc: string; averageWordLength: number
}
/** GET /api/leaderboard?period=week|all */
export interface LeaderboardDto { period: 'week' | 'all'; total: number; rows: LeaderboardRowDto[] }

export interface CoopResultDto { tilesTotal: number; tilesScored: number; completed: boolean; secondsLeft: number; stars: number }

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
/** What changed since the grid this connection last heard: tiles placed or moved, and tile ids taken off. */
export interface GridPatchedDto { ownerId: number; version: number; tiles: PlacedTileDto[]; removed: number[] }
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
  GridPatched: GridPatchedDto
  ActionAck: string
  ActionRejected: ActionRejectedDto
  DrawHappened: PoolEventDto
  SwapHappened: PoolEventDto
  PlayerFrozen: { playerId: number; untilUtc: string; invalidWords: string[] }
  PlayerUnfrozen: number
  RoundEnded: RoundResultsDto
  PlayersChanged: PlayerDto[]
  /** Big groups: only tile counts changed. Flat [playerId, rackCount, gridCount, …] for the players that changed. */
  PlayerCounts: number[]
  Kicked: string
  TvGrid: OwnerGridDto
  TvGridPatched: TvGridPatchedDto
  Scoreboard: ScoreboardDto
  TeamPing: TeamPingDto
  /** The pool count changed without a Draw or Swap (Co-op refills). */
  PoolChanged: number
  /** The room is closing (too old, or sat empty): a message for people. */
  RoomClosed: string
}
