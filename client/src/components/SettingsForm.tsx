import { useEffect, useState } from 'react'
import { COOP_PRESETS, type CpuDifficulty } from '../lib/contracts'
import { STANDARD_TILES, defaultHandSize, gameKind, withGameKind, type GameKind, type SetupKind, type SetupSettings } from '../lib/setupSettings'
import { Choices, RangeField, chip } from './FormFields'
import { ThemeGateField, ThemeSettings } from './ThemeSettings'

const GAME_NOTES: Record<GameKind, string> = {
  race: 'Everyone races to empty their rack first.',
  theme: 'A race where your grid needs words on a theme to finish.',
  coop: 'Everyone builds one grid together from a shared pool, against the clock.',
}

const DIFFICULTIES: { value: CpuDifficulty; label: string; blurb: string }[] = [
  { value: 'Easy', label: 'Easy', blurb: 'short words, takes its time' },
  { value: 'Medium', label: 'Medium', blurb: 'a fair fight' },
  { value: 'Hard', label: 'Hard', blurb: 'fast, long words' },
]

/**
 * The setup form shared by single player and the online lobby. The choices that shape the game come
 * first; tuning (tile counts, word rules, Assist…) sits behind "More options" so a first game is two taps.
 * @param humans people in the room (1 for single player); used for the default hand and the pool limit.
 * @param readOnly shows the values without letting them change (non-VIP in the lobby); all options show.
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
  const [showMore, setShowMore] = useState(false)
  const set = (patch: Partial<SetupSettings>) => onChange({ ...value, ...patch })
  const online = kind === 'online'
  const race = !value.coop
  const cpus = kind !== 'clock' && race
  const players = humans + (kind === 'clock' ? 0 : value.cpuCount)
  const minHand = kind === 'clock' ? 11 : 7
  const hand = Math.max(value.handSize ?? defaultHandSize(players), minHand)
  const maxPool = Math.max(0, STANDARD_TILES - hand * players)
  const pool = Math.min(value.poolSize ?? maxPool, maxPool)
  const cpuChoices = kind === 'cpu' ? [1, 2, 3] : [0, 1, 2, 3]
  const coopPreset = COOP_PRESETS[value.coopDifficulty]
  const field = { readOnly }

  const handField = (
    <RangeField label={`Starting tiles ${kind === 'clock' ? '' : 'each'}`} ariaLabel="Starting tiles" testId="hand-size" shown={hand}
      min={minHand} max={30} value={hand} onChange={(n) => set({ handSize: n })} {...field}>
      <span className="flex justify-between text-xs opacity-70"><span>{minHand} · quick</span><span>30 · long</span></span>
    </RangeField>
  )

  return (
    <div className="grid w-full max-w-xs gap-5" data-testid="settings">
      {online && (
        <Choices legend="Game" cols={3} {...field}
          options={[{ value: 'race' as const, label: 'Race' }, { value: 'theme' as const, label: 'Theme' }, { value: 'coop' as const, label: 'Co-op' }]}
          picked={gameKind(value)} onPick={(k) => onChange(withGameKind(value, k))}
          note={GAME_NOTES[gameKind(value)]} />
      )}

      {value.theme !== null && <ThemeSettings value={value} onChange={set} {...field} />}

      {online && value.coop && (
        <>
          <Choices legend="Difficulty" cols={3} {...field}
            options={(['Chill', 'Normal', 'Spicy'] as const).map((d) => ({ value: d, label: d }))} picked={value.coopDifficulty}
            onPick={(d) => set({ coopDifficulty: d, coopMinutes: null })}
            note={<span data-testid="coop-pool">
              {Math.min(STANDARD_TILES, coopPreset.base + coopPreset.perPlayer * humans)} tiles to place
              {value.coopDifficulty === 'Spicy' ? ', any words allowed' : ', family-friendly words'}. Racks of 7 refill as you play.
            </span>} />
          <RangeField label="Timer" ariaLabel="Timer minutes" testId="coop-minutes" shown={`${value.coopMinutes ?? coopPreset.minutes}:00`}
            min={2} max={10} value={value.coopMinutes ?? coopPreset.minutes} onChange={(n) => set({ coopMinutes: n })} {...field} />
        </>
      )}

      {online && race && (
        <Choices legend="Teams" cols={4} {...field}
          options={[0, 2, 3, 4].map((n) => ({ value: n, label: n === 0 ? 'Off' : String(n), ariaLabel: n === 0 ? 'No teams' : `${n} teams` }))}
          picked={value.teamCount} onPick={(n) => set({ teamCount: n })}
          note={value.teamCount > 0 ? 'Each team builds one grid together; everyone keeps their own rack.' : undefined} />
      )}

      {cpus && (
        <Choices legend={kind === 'cpu' ? 'Opponents' : 'CPU players'} cols={cpuChoices.length} {...field}
          options={cpuChoices.map((n) => ({ value: n, label: n === 0 ? 'None' : `${n} CPU${n === 1 ? '' : 's'}`, ariaLabel: `${n} CPU${n === 1 ? '' : 's'}` }))}
          picked={value.cpuCount} onPick={(n) => set({ cpuCount: n })} />
      )}

      {cpus && value.cpuCount > 0 && (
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

      {kind === 'clock' && handField}

      {!readOnly && (
        <button type="button" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}
          className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-2 text-left font-semibold active:bg-black/30">
          More options <span aria-hidden className={`transition-transform ${showMore ? 'rotate-90' : ''}`}>›</span>
        </button>
      )}

      {(showMore || readOnly) && (
        <div className="grid gap-5" data-testid="more-options">
          {kind !== 'clock' && race && handField}

          {cpus && (
            <RangeField label="Pool" ariaLabel="Pool size" testId="pool-size" shown={pool}
              min={0} max={maxPool} step={2} value={pool} onChange={(n) => set({ poolSize: n })} {...field}>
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
            </RangeField>
          )}

          {value.theme !== null && <ThemeGateField value={value} onChange={set} {...field} />}

          <Choices legend="Shortest word" cols={2} {...field}
            options={[2, 3].map((n) => ({ value: n, label: `${n} letters${n === 2 ? ' (AT, OX…)' : ''}` }))}
            picked={value.minWordLength} onPick={(n) => set({ minWordLength: n })}
            note={`Applies to every word on the grid, crossings included${cpus && value.cpuCount > 0 ? ', for CPUs too' : ''}.`} />

          {party && race && (
            <RangeField label="Points to win the match" ariaLabel="Points to win" testId="points-to-win" shown={value.pointsToWin}
              min={5} max={30} value={value.pointsToWin} onChange={(n) => set({ pointsToWin: n })} {...field}>
              <span className="block text-xs opacity-70">Round winner +3, everyone else with 5 or fewer tiles left +1.</span>
            </RangeField>
          )}

          <Choices legend="Assist" cols={2} {...field}
            options={[{ value: false, label: 'Off', ariaLabel: 'Assist off' }, { value: true, label: 'On', ariaLabel: 'Assist on' }]}
            picked={value.assist} onPick={(v) => set({ assist: v })}
            note="Underlines words that aren't in the dictionary as you build." />

          {online && <HouseWords words={value.houseWords} readOnly={readOnly} onChange={(houseWords) => set({ houseWords })} />}

          {online && race && (
            <Choices legend="Invalid DONE" cols={2} {...field}
              options={[{ value: 'PartyFreeze' as const, label: 'Freeze 15 s' }, { value: 'Strict' as const, label: 'Out of the round' }]}
              picked={value.donePenalty} onPick={(v) => set({ donePenalty: v })} />
          )}
        </div>
      )}
    </div>
  )
}

/** Up to 50 extra words for this room: names, slang, in-jokes. Saved when the field loses focus. */
function HouseWords({ words, readOnly, onChange }: { words: string[]; readOnly?: boolean; onChange: (w: string[]) => void }) {
  const [text, setText] = useState(words.join(', '))
  // Only when the saved words change: a snapshot (someone joining) must not wipe what the VIP is typing.
  const saved = words.join(', ')
  useEffect(() => setText(saved), [saved])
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
