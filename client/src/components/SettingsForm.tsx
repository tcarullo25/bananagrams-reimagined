import { useEffect, useState } from 'react'
import { COOP_PRESETS, type CoopDifficulty, type CpuDifficulty, type RoomSettingsDto } from '../lib/contracts'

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

const DIFFICULTIES: { value: CpuDifficulty; label: string; blurb: string }[] = [
  { value: 'Easy', label: 'Easy', blurb: 'short words, takes its time' },
  { value: 'Medium', label: 'Medium', blurb: 'a fair fight' },
  { value: 'Hard', label: 'Hard', blurb: 'fast, long words' },
]

/** Choice chips: ivory when picked (like a tile), a dark patch of felt otherwise. */
const chip = (on: boolean) =>
  `rounded-lg py-2 font-bold disabled:cursor-default ${on ? 'bg-tile text-ink shadow-[0_3px_0_var(--color-tile-edge)]' : 'bg-black/25'}`

/**
 * @param humans people in the room (1 for single player); used for the default hand and the pool limit.
 * @param readOnly shows the values without letting them change (non-VIP in the lobby).
 */
export function SettingsForm({ value, onChange, kind, humans, readOnly, party }: {
  value: SetupSettings
  onChange: (v: SetupSettings) => void
  kind: SetupKind
  humans: number
  readOnly?: boolean
  /** A Party (TV) room: adds points to win. */
  party?: boolean
}) {
  const set = (patch: Partial<SetupSettings>) => onChange({ ...value, ...patch })
  const players = humans + (kind === 'clock' ? 0 : value.cpuCount)
  const minHand = kind === 'clock' ? 11 : 7
  const hand = Math.max(value.handSize ?? defaultHandSize(players), minHand)
  const maxPool = Math.max(0, STANDARD_TILES - hand * players)
  const pool = Math.min(value.poolSize ?? maxPool, maxPool)
  const cpuChoices = kind === 'cpu' ? [1, 2, 3] : [0, 1, 2, 3]

  return (
    <div className="grid w-full max-w-xs gap-5" data-testid="settings">
      {kind === 'online' && (
        <fieldset>
          <legend className="font-semibold">Game</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([[false, 'Race'], [true, 'Co-op']] as const).map(([v, label]) => (
              <button key={label} type="button" disabled={readOnly} aria-pressed={value.coop === v}
                onClick={() => set({ coop: v, ...(v ? { teamCount: 0, cpuCount: 0 } : {}) })} className={chip(value.coop === v)}>
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs opacity-70">
            {value.coop ? 'Everyone builds one grid together from a shared pool, against the clock.' : 'Everyone races to empty their rack first.'}
          </p>
        </fieldset>
      )}

      {kind === 'online' && value.coop && (
        <>
          <fieldset>
            <legend className="font-semibold">Difficulty</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['Chill', 'Normal', 'Spicy'] as const).map((d) => (
                <button key={d} type="button" disabled={readOnly} aria-pressed={value.coopDifficulty === d}
                  onClick={() => set({ coopDifficulty: d, coopMinutes: null })} className={chip(value.coopDifficulty === d)}>{d}</button>
              ))}
            </div>
            <p className="mt-1.5 text-xs opacity-70" data-testid="coop-pool">
              {Math.min(STANDARD_TILES, COOP_PRESETS[value.coopDifficulty].base + COOP_PRESETS[value.coopDifficulty].perPlayer * humans)} tiles to place
              {value.coopDifficulty === 'Spicy' ? ', any words allowed' : ', family-friendly words'}. Racks of 7 refill as you play.
            </p>
          </fieldset>
          <label>
            <span className="flex justify-between font-semibold">
              Timer <span className="tabular-nums text-action" data-testid="coop-minutes">{value.coopMinutes ?? COOP_PRESETS[value.coopDifficulty].minutes}:00</span>
            </span>
            <input type="range" min={2} max={10} value={value.coopMinutes ?? COOP_PRESETS[value.coopDifficulty].minutes} aria-label="Timer minutes"
              disabled={readOnly} onChange={(e) => set({ coopMinutes: Number(e.target.value) })} className="mt-2 w-full accent-action" />
          </label>
        </>
      )}

      {kind === 'online' && !value.coop && (
        <fieldset>
          <legend className="font-semibold">Teams</legend>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {[0, 2, 3, 4].map((n) => (
              <button key={n} type="button" disabled={readOnly} aria-pressed={value.teamCount === n}
                aria-label={n === 0 ? 'No teams' : `${n} teams`}
                onClick={() => set({ teamCount: n, cpuCount: n > 0 ? 0 : value.cpuCount })} className={chip(value.teamCount === n)}>
                {n === 0 ? 'Off' : n}
              </button>
            ))}
          </div>
          {value.teamCount > 0 && <p className="mt-1.5 text-xs opacity-70">Each team builds one grid together; everyone keeps their own rack.</p>}
        </fieldset>
      )}

      {kind !== 'clock' && value.teamCount === 0 && !value.coop && (
        <fieldset>
          <legend className="font-semibold">{kind === 'cpu' ? 'Opponents' : 'CPU players'}</legend>
          <div className={`mt-2 grid gap-2 ${cpuChoices.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
            {cpuChoices.map((n) => (
              <button key={n} type="button" disabled={readOnly} aria-pressed={value.cpuCount === n}
                aria-label={`${n} CPU${n === 1 ? '' : 's'}`}
                onClick={() => set({ cpuCount: n })} className={chip(value.cpuCount === n)}>
                {n === 0 ? 'None' : '🤖'.repeat(n)}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {kind !== 'clock' && value.cpuCount > 0 && !value.coop && (
        <fieldset>
          <legend className="font-semibold">Difficulty</legend>
          <div className="mt-2 grid gap-2">
            {DIFFICULTIES.map((d) => (
              <button key={d.value} type="button" disabled={readOnly} aria-pressed={value.difficulty === d.value}
                onClick={() => set({ difficulty: d.value })}
                className={`flex justify-between px-3 text-left ${chip(value.difficulty === d.value)}`}>
                <span>{d.label}</span><span className="text-sm font-normal opacity-80">{d.blurb}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {!value.coop && <label>
        <span className="flex justify-between font-semibold">
          Starting tiles {kind === 'clock' ? '' : 'each'}
          <span className="tabular-nums text-action" data-testid="hand-size">{hand}</span>
        </span>
        <input type="range" min={minHand} max={30} value={hand} aria-label="Starting tiles" disabled={readOnly}
          onChange={(e) => set({ handSize: Number(e.target.value) })} className="mt-2 w-full accent-action" />
        <span className="flex justify-between text-xs opacity-70"><span>{minHand} · quick</span><span>30 · long</span></span>
      </label>}

      {kind !== 'clock' && !value.coop && (
        <label>
          <span className="flex justify-between font-semibold">
            Pool <span className="tabular-nums text-action" data-testid="pool-size">{pool}</span>
          </span>
          <input type="range" min={0} max={maxPool} step={2} value={pool} aria-label="Pool size" disabled={readOnly}
            onChange={(e) => set({ poolSize: Number(e.target.value) })} className="mt-2 w-full accent-action" />
          <span className="flex justify-between text-xs opacity-70">
            <span>0 · straight to DONE</span>
            {value.poolSize === null || pool === maxPool || readOnly
              ? <span>all 144 tiles</span>
              : <button type="button" className="underline" onClick={() => set({ poolSize: null })}>use all 144</button>}
            <span>{maxPool} · full set</span>
          </span>
          <span className="mt-1 block text-xs opacity-70">
            The shared pile you DRAW from. Smaller games use fewer tiles with the same mix, never more than the
            144-tile set (so at most 2 Qs).
          </span>
        </label>
      )}

      <fieldset>
        <legend className="font-semibold">Shortest word</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[2, 3].map((n) => (
            <button key={n} type="button" disabled={readOnly} aria-pressed={value.minWordLength === n}
              onClick={() => set({ minWordLength: n })} className={chip(value.minWordLength === n)}>
              {n} letters{n === 2 ? ' (AT, OX…)' : ''}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs opacity-70">
          Applies to every word on the grid, crossings included{kind !== 'clock' && value.cpuCount > 0 && !value.coop ? ', for CPUs too' : ''}.
        </p>
      </fieldset>

      {party && !value.coop && (
        <label>
          <span className="flex justify-between font-semibold">
            Points to win the match <span className="tabular-nums text-action" data-testid="points-to-win">{value.pointsToWin}</span>
          </span>
          <input type="range" min={5} max={30} value={value.pointsToWin} aria-label="Points to win" disabled={readOnly}
            onChange={(e) => set({ pointsToWin: Number(e.target.value) })} className="mt-2 w-full accent-action" />
          <span className="block text-xs opacity-70">Round winner +3, everyone else with 5 or fewer tiles left +1.</span>
        </label>
      )}

      <fieldset>
        <legend className="font-semibold">Assist</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {([[false, 'Off'], [true, 'On']] as const).map(([v, label]) => (
            <button key={label} type="button" disabled={readOnly} aria-pressed={value.assist === v}
              aria-label={`Assist ${label.toLowerCase()}`} onClick={() => set({ assist: v })} className={chip(value.assist === v)}>{label}</button>
          ))}
        </div>
        <p className="mt-1.5 text-xs opacity-70">Underlines words that aren't in the dictionary as you build.</p>
      </fieldset>

      {kind === 'online' && (
        <HouseWords words={value.houseWords} readOnly={readOnly} onChange={(houseWords) => set({ houseWords })} />
      )}

      {kind === 'online' && !value.coop && (
        <fieldset>
          <legend className="font-semibold">Invalid DONE</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([['PartyFreeze', 'Freeze 15 s'], ['Strict', 'Out of the round']] as const).map(([v, label]) => (
              <button key={v} type="button" disabled={readOnly} aria-pressed={value.donePenalty === v}
                onClick={() => set({ donePenalty: v })} className={chip(value.donePenalty === v)}>
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}

/** Up to 50 extra words for this room: names, slang, in-jokes. Saved when the field loses focus. */
function HouseWords({ words, readOnly, onChange }: { words: string[]; readOnly?: boolean; onChange: (w: string[]) => void }) {
  const [text, setText] = useState(words.join(', '))
  useEffect(() => setText(words.join(', ')), [words])
  const parse = (t: string) => [...new Set(t.split(/[\s,]+/).map((w) => w.trim().toUpperCase()).filter((w) => /^[A-Z]{2,15}$/.test(w)))].slice(0, 50)
  return (
    <label className="grid gap-1.5">
      <span className="font-semibold">House words <span className="font-normal opacity-70">({words.length}/50)</span></span>
      {readOnly ? (
        <span className="text-sm opacity-80" data-testid="house-words">{words.length ? words.join(', ') : 'None'}</span>
      ) : (
        <input value={text} onChange={(e) => setText(e.target.value)} onBlur={() => onChange(parse(text))}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
          placeholder="Names or slang, separated by commas" aria-label="House words"
          className="w-full min-w-0 rounded-lg bg-tile px-3 py-2 text-ink outline-none ring-action focus:ring-4" />
      )}
      <span className="text-xs opacity-70">Extra words allowed in this room only.</span>
    </label>
  )
}
