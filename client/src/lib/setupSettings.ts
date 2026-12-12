/**
 * The game-setup model shared by the single-player setup screen and the online lobby, and how it
 * maps to and from the server's RoomSettingsDto. Pure: no React.
 */
import type { CoopDifficulty, CpuDifficulty, RoomSettingsDto, ThemeGate } from './contracts'
import { defaultPool, maxHand, maxPool } from './roomSize'

/** Settings shared by the single-player setup and the online lobby. */
export interface SetupSettings {
  /** null = by player count (21 / 15 / 11). */
  handSize: number | null
  /** null = the default: every tile left in a set of 144, or about 7 DRAWs in a big group (lib/roomSize). */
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
  /** Theme Race: a theme id or 'surprise'; null = not a Theme Race. */
  theme: string | null
  /** Theme Race: distinct theme words needed (1–5). */
  themeWords: number
  themeGate: ThemeGate
}

/** The kind of game an online room plays: everyone races, races on a theme, or builds together. */
export type GameKind = 'race' | 'theme' | 'coop'
/** The theme a new Theme Race starts on. */
export const DEFAULT_THEME = 'holidays'

export const gameKind = (s: SetupSettings): GameKind => (s.coop ? 'coop' : s.theme !== null ? 'theme' : 'race')

/** Switches the game kind, keeping the other choices (and the theme, once picked) sensible. */
export function withGameKind(s: SetupSettings, kind: GameKind): SetupSettings {
  if (kind === 'coop') return { ...s, coop: true, theme: null, teamCount: 0, cpuCount: 0 }
  return { ...s, coop: false, theme: kind === 'theme' ? (s.theme ?? DEFAULT_THEME) : null }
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
  theme: null,
  themeWords: 3,
  themeGate: 'Done',
})

/** A Theme Race setup (single player against CPUs, or a new online room). */
export const themedSetup = (kind: SetupKind): SetupSettings => withGameKind(defaultSetup(kind), 'theme')

export const defaultHandSize = (players: number) => (players <= 4 ? 21 : players <= 6 ? 15 : 11)

/** The starting hand and pool as the form shows them: the picked values, held within what the room's tiles allow. */
export function tileCounts(value: SetupSettings, kind: SetupKind, players: number) {
  const minHand = kind === 'clock' ? 11 : 7
  const handMax = Math.max(minHand, maxHand(players))
  const hand = Math.min(Math.max(value.handSize ?? defaultHandSize(players), minHand), handMax)
  const poolMax = maxPool(players, hand)
  const pool = Math.min(value.poolSize ?? defaultPool(players, hand), poolMax)
  return { minHand, handMax, hand, poolMax, pool }
}

export function toRoomSettings(s: SetupSettings, kind: SetupKind, players: number): RoomSettingsDto {
  // More players may have joined since the hand was picked: never ask for more than the tiles can deal.
  const handSize = s.handSize === null ? null : Math.min(s.handSize, Math.max(7, maxHand(players)))
  const hand = handSize ?? defaultHandSize(players)
  return {
    handSize,
    poolSize: kind === 'clock' || s.poolSize === null ? null : Math.min(s.poolSize, maxPool(players, hand)),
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
    theme: s.coop ? null : s.theme,
    themeWords: s.themeWords,
    themeGate: s.themeGate,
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
    theme: dto.theme ?? null,
    themeWords: dto.themeWords ?? 3,
    themeGate: dto.themeGate ?? 'Done',
  }
}
