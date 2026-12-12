import type { RoundResultsDto, RoundThemeDto } from '../lib/contracts'
import type { ThemeProgress } from '../lib/theme'
import { shortList } from '../lib/roomSize'
import { MoreRows } from './MoreRows'

/** The four-point star that marks theme words everywhere (with the double bar on tiles). */
export const THEME_MARK = '✦'

/**
 * Theme Race, in game: the round's theme, how many theme words the grid has of those needed
 * (one pip each), and which ones. Sits under the top bar.
 */
export function ThemeBar({ theme, progress }: { theme: RoundThemeDto; progress: ThemeProgress }) {
  const pips = Array.from({ length: theme.wordsNeeded }, (_, i) => i < progress.count)
  return (
    <div className="mx-3 mb-2 flex items-center gap-2 rounded-lg bg-black/25 px-3 py-1.5 text-sm" data-testid="theme-bar"
      title={theme.blurb}>
      <span className="text-action" aria-hidden>{THEME_MARK}</span>
      <span className="font-bold" data-testid="theme-name">{theme.name}</span>
      <span className="flex gap-1" aria-hidden>
        {pips.map((on, i) => (
          <span key={i} className={`h-2.5 w-2.5 rounded-full ${on ? 'bg-action' : 'bg-black/40 ring-1 ring-white/30'}`} />
        ))}
      </span>
      <span className={`font-bold tabular-nums ${progress.met ? 'text-action' : ''}`} data-testid="theme-count"
        aria-label={`${progress.count} of ${theme.wordsNeeded} theme words`}>
        {progress.count}/{theme.wordsNeeded}
      </span>
      <span className="min-w-0 truncate opacity-75">
        {progress.words.length > 0 ? progress.words.join(' · ') : theme.gate === 'DrawAndDone' ? 'needed to DRAW and finish' : 'needed to finish'}
      </span>
    </div>
  )
}

/** Theme Race results: who had the most theme words, and everyone's list (`limit` cuts a big group's; your own row stays). */
export function ThemeResults({ results, me, limit = Infinity }: { results: RoundResultsDto; me: number | null; limit?: number }) {
  const rows = results.themeWords
  if (!rows || rows.length === 0) return null
  const cut = shortList(rows, limit, (r) => r.playerId === me)
  const best = rows[0].words.length
  const solo = rows.length === 1
  return (
    <section className="mt-5" data-testid="result-theme">
      {!solo && best > 0 && (
        <p className="mb-2 opacity-80">Most on theme: <span className="font-bold text-action opacity-100" data-testid="result-most-on-theme">
          {rows.filter((r) => r.words.length === best).map((r) => (r.playerId === me ? 'You' : r.name)).join(' & ')}</span> ({best})</p>
      )}
      <ul className="grid gap-1">
        {cut.rows.map(({ row: r }) => (
          <li key={r.playerId} className="rounded-md bg-black/25 px-3 py-1.5">
            <span className={`font-semibold ${r.playerId === me ? 'text-action' : ''}`}>
              {solo ? 'Theme words' : r.playerId === me ? 'You' : r.name}
            </span>
            <span className="ml-2 text-sm opacity-80">
              {r.words.length === 0 ? 'none' : r.words.map((w) => `${THEME_MARK} ${w}`).join('  ')}
            </span>
          </li>
        ))}
      </ul>
      <MoreRows more={cut.more} />
    </section>
  )
}
