/**
 * The game-setup model shared by the single-player setup screen and the online lobby, and how it
 * maps to and from the server's RoomSettingsDto. Pure: no React.
 */
import type { CoopDifficulty, CpuDifficulty, RoomSettingsDto } from './contracts'

/** Settings shared by the single-player setup and the online lobby. */
export interface SetupSettings {
  /** null = by player count (21 / 15 / 11). */
  handSize: number | null
  /** null = all 144 tiles. */
  poolSize: number | null
  minWordLength: number
  cpuCount: number
  difficulty: CpuDifficulty
  donePenalty: 'PartyFreeze' | 'Strict'
  /** Party rooms only. */
  pointsToWin: number
  familyFilter: boolean
  /** 0 = off; 2–4 teams (online rooms). */
  teamCount: number
  coop: boolean
  coopDifficulty: CoopDifficulty
  /** null = the difficulty's default. */
  coopMinutes: number | null
  assist: boolean
  houseWords: string[]
}

export type SetupKind = 'clock' | 'cpu' | 'online'

export const defaultSetup = (kind: SetupKind): SetupSettings => ({
  handSize: kind === 'online' ? null : 21,
  poolSize: null,
  minWordLength: 3,
  cpuCount: kind === 'cpu' ? 1 : 0,
  difficulty: 'Medium',
  donePenalty: 'PartyFreeze',
  pointsToWin: 10,
  familyFilter: false,
  teamCount: 0,
  coop: false,
  coopDifficulty: 'Normal',
  coopMinutes: null,
  assist: false,
  houseWords: [],
})

export const defaultHandSize = (players: number) => (players <= 4 ? 21 : players <= 6 ? 15 : 11)
export const STANDARD_TILES = 144

export function toRoomSettings(s: SetupSettings, kind: SetupKind, players: number): RoomSettingsDto {
  const hand = s.handSize ?? defaultHandSize(players)
  const maxPool = Math.max(0, STANDARD_TILES - hand * players)
  return {
    handSize: s.handSize,
    poolSize: kind === 'clock' || s.poolSize === null ? null : Math.min(s.poolSize, maxPool),
    minWordLength: s.minWordLength,
    cpuOpponents: kind === 'clock' ? 0 : s.cpuCount,
    cpuDifficulty: s.difficulty,
    donePenalty: s.donePenalty,
    pointsToWin: s.pointsToWin,
    familyFilter: s.familyFilter,
    teamCount: kind === 'online' && !s.coop ? s.teamCount : 0,
    coop: kind === 'online' && s.coop,
    coopDifficulty: s.coopDifficulty,
    coopMinutes: s.coopMinutes,
    assist: s.assist,
    houseWords: kind === 'online' ? s.houseWords : [],
    ...(kind === 'online' && s.coop ? { cpuOpponents: 0, poolSize: null, handSize: null } : {}),
  }
}

export function fromRoomSettings(dto: RoomSettingsDto): SetupSettings {
  return {
    handSize: dto.handSize ?? null,
    poolSize: dto.poolSize ?? null,
    minWordLength: dto.minWordLength ?? 3,
    cpuCount: dto.cpuOpponents ?? 0,
    difficulty: dto.cpuDifficulty ?? 'Medium',
    donePenalty: dto.donePenalty ?? 'PartyFreeze',
    pointsToWin: dto.pointsToWin ?? 10,
    familyFilter: dto.familyFilter ?? false,
    teamCount: dto.teamCount ?? 0,
    coop: dto.coop ?? false,
    coopDifficulty: dto.coopDifficulty ?? 'Normal',
    coopMinutes: dto.coopMinutes ?? null,
    assist: dto.assist ?? false,
    houseWords: dto.houseWords ?? [],
  }
}
