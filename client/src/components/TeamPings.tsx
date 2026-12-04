import type { PingKind } from '../lib/contracts'

const QUICK_PINGS: [PingKind, string, string][] = [
  ['NeedVowel', 'Vowel?', 'Need a vowel'],
  ['NeedConsonant', 'Consonant?', 'Need a consonant'],
  ['Stuck', 'Stuck', "I'm stuck"],
]

/** Teams: one-tap messages to teammates, plus "Look here" (then tap a spot on the grid). */
export function TeamPings({ onPing, lookMode, onToggleLook }: {
  onPing: (kind: PingKind) => void
  lookMode: boolean
  onToggleLook: () => void
}) {
  return (
    <div className="flex justify-center gap-1.5 overflow-x-auto px-3.5 pt-1.5 text-sm" data-testid="pings">
      {QUICK_PINGS.map(([kind, short, full]) => (
        <button key={kind} type="button" onClick={() => onPing(kind)} aria-label={full} title={full}
          className="shrink-0 rounded-full bg-black/25 px-3 py-1.5 font-semibold active:bg-black/40">{short}</button>
      ))}
      <button type="button" aria-pressed={lookMode} onClick={onToggleLook}
        className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${lookMode ? 'bg-action text-ink' : 'bg-black/25 active:bg-black/40'}`}>
        {lookMode ? 'Tap a spot…' : 'Look here'}
      </button>
    </div>
  )
}
