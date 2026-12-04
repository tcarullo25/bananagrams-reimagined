import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { TableSurface } from '../design'
import { formatClock } from '../lib/board'
import type { LeaderboardDto } from '../lib/contracts'

type Period = 'week' | 'all'

/** Solitaire high scores: this week or all time. `?me=<entryId>` highlights the game just played. */
export function LeaderboardPage() {
  const [params] = useSearchParams()
  const me = params.get('me')
  const [period, setPeriod] = useState<Period>(() => (params.get('period') === 'all' ? 'all' : 'week'))
  const [board, setBoard] = useState<LeaderboardDto | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let live = true
    setBoard(null)
    setError(false)
    fetch(`/api/leaderboard?period=${period}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
      .then((b: LeaderboardDto) => { if (live) setBoard(b) }, () => { if (live) setError(true) })
    return () => { live = false }
  }, [period])

  return (
    <TableSurface className="min-h-dvh flex flex-col items-center p-6">
      <h1 className="tp-display mt-6 text-4xl">🏆 Leaderboard</h1>
      <p className="mt-2 opacity-80">Solitaire · 144 tiles · same rules for everyone</p>

      <div className="mt-6 grid w-full max-w-xs grid-cols-2 gap-1 rounded-xl bg-black/25 p-1" role="radiogroup" aria-label="Period">
        {([['week', 'This week'], ['all', 'All time']] as const).map(([value, label]) => (
          <button key={value} type="button" role="radio" aria-checked={period === value} onClick={() => setPeriod(value)}
            className={`rounded-lg py-2 text-sm font-bold ${period === value ? 'bg-tile text-ink' : ''}`}>{label}</button>
        ))}
      </div>

      <div className="mt-5 w-full max-w-md">
        {error && <p className="text-center opacity-80">Couldn't load the leaderboard. Try again in a moment.</p>}
        {!error && !board && <p className="text-center opacity-60">Loading…</p>}
        {board && board.rows.length === 0 && (
          <p className="text-center opacity-80" data-testid="leaderboard-empty">No games yet. Be the first!</p>
        )}
        {board && board.rows.length > 0 && (
          <ol className="grid gap-1.5" data-testid="leaderboard">
            {board.rows.map((r) => (
              <li key={r.id} data-testid="leaderboard-row" aria-current={r.id === me ? 'true' : undefined}
                className={`grid grid-cols-[2.25rem_1fr_auto] items-center gap-x-3 rounded-xl px-3 py-2 ${r.id === me ? 'bg-action text-ink' : 'bg-black/25'}`}>
                <span className="tp-display text-center text-xl tabular-nums">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{r.name}</span>
                  <span className="block truncate text-xs opacity-75">
                    {formatClock(r.seconds)} · {r.averageWordLength > 0 ? `avg ${r.averageWordLength.toFixed(1)} letters` : `${r.words} words`}{r.longestWord ? ` · ${r.longestWord}` : ''}{r.swaps ? ` · ${r.swaps} swap${r.swaps === 1 ? '' : 's'}` : ''}
                  </span>
                </span>
                <span className="tp-display text-2xl tabular-nums">{r.score.toLocaleString('en-US')}</span>
              </li>
            ))}
          </ol>
        )}
        {board && board.total > board.rows.length && (
          <p className="mt-3 text-center text-sm opacity-70">Top {board.rows.length} of {board.total} games</p>
        )}
      </div>

      <nav className="mt-8 flex gap-2 pb-8">
        <Link to="/solo?vs=solitaire" className="tp-button" data-variant="primary">Play Solitaire</Link>
        <Link to="/" className="tp-button" data-variant="ghost">Home</Link>
      </nav>
    </TableSurface>
  )
}
