import type { PlacedTileDto, RoundResultsDto } from '../lib/contracts'
import { formatClock } from '../lib/board'

interface Props {
  results: RoundResultsDto
  me: number | null
  /** Solo is a race against the clock; otherwise a race against other players. */
  solo: boolean
  /** Buttons (or a waiting message) under the results; differs for solo, the VIP and everyone else. */
  actions: React.ReactNode
}

export function ResultsView({ results, me, solo, actions }: Props) {
  const won = results.winnerPlayerId != null
  const iWon = won && results.winnerPlayerId === me
  const title = solo ? (won ? 'Solved!' : 'Round over')
    : iWon ? 'You win!' : won ? `${results.winnerName} wins` : 'Round over'
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-stone-950 p-4" role="dialog" aria-modal aria-label="Results">
      <div className="mx-auto max-w-md pt-[env(safe-area-inset-top)]">
        <h1 className={`mt-6 text-center text-4xl font-black ${solo || iWon ? 'text-amber-300' : 'text-sky-300'}`} data-testid="result-title">{title}</h1>
        {won && (
          <p className="mt-1 text-center text-lg text-stone-300">
            Time: <span className="font-bold text-stone-50 tabular-nums" data-testid="result-time">{formatClock(results.elapsedSeconds)}</span>
          </p>
        )}
        {results.winningGrid.length > 0 && <MiniGrid tiles={results.winningGrid} />}
        {results.winningWords.length > 0 && (
          <>
            <h2 className="mt-5 text-sm uppercase tracking-wider text-stone-400">{results.winningWords.length} word{results.winningWords.length === 1 ? '' : 's'}</h2>
            <ul className="mt-2 flex flex-wrap gap-2" data-testid="result-words">
              {results.winningWords.map((w, i) => (
                <li key={i} className="rounded-md bg-stone-800 px-2.5 py-1 font-mono font-bold tracking-wider">{w.text}</li>
              ))}
            </ul>
          </>
        )}
        {!solo && (
          <ul className="mt-5 grid gap-1" data-testid="result-standings">
            {[...results.tilesRemaining].sort((a, b) => a.tiles - b.tiles).map((t) => (
              <li key={t.playerId} className="flex justify-between rounded-md bg-stone-900 px-3 py-1.5">
                <span className={t.playerId === me ? 'font-bold text-amber-200' : ''}>{t.playerId === me ? 'You' : t.name}</span>
                <span className="tabular-nums text-stone-300">{t.tiles === 0 ? 'finished' : `${t.tiles} left`}</span>
              </li>
            ))}
          </ul>
        )}
        {results.fastestDraw && (
          <p className="mt-4 text-stone-300">Fastest draw: <span className="font-bold text-stone-50">
            {results.fastestDraw.playerId === me ? 'You' : results.fastestDraw.name}</span> ({results.fastestDraw.seconds.toFixed(1)} s)</p>
        )}
        {results.longestWord && (
          <p className="mt-4 text-stone-300">Longest word: <span className="font-bold text-stone-50">{results.longestWord.word}</span></p>
        )}
        <div className="mt-8 grid gap-2 pb-8">{actions}</div>
      </div>
    </div>
  )
}

/** Static, auto-fitted render of a finished grid. */
function MiniGrid({ tiles }: { tiles: PlacedTileDto[] }) {
  const xs = tiles.map((t) => t.x), ys = tiles.map((t) => t.y)
  const minX = Math.min(...xs), minY = Math.min(...ys)
  const cols = Math.max(...xs) - minX + 1, rows = Math.max(...ys) - minY + 1
  const cell = Math.max(14, Math.min(36, Math.floor(320 / Math.max(cols, rows))))
  return (
    <div className="mt-5 flex justify-center overflow-x-auto">
      <div className="relative shrink-0" style={{ width: cols * cell, height: rows * cell }} aria-label="Your finished grid">
        {tiles.map((t) => (
          <div
            key={t.id}
            className="absolute flex items-center justify-center rounded bg-amber-100 font-black text-stone-900 border-b-2 border-amber-400"
            style={{ left: (t.x - minX) * cell + 1, top: (t.y - minY) * cell + 1, width: cell - 2, height: cell - 2, fontSize: cell * 0.6 }}
          >
            {t.letter}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A results-screen button. `primary` is the big yellow one (give it autoFocus so Enter presses it). */
export function ResultsButton({ variant = 'secondary', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost'
}) {
  const style = {
    primary: 'bg-amber-400 py-3 text-lg font-black text-stone-950 active:bg-amber-300',
    secondary: 'bg-stone-800 py-3 font-bold active:bg-stone-700',
    ghost: 'py-3 font-semibold text-stone-400 active:bg-stone-900',
  }[variant]
  return <button type="button" className={`rounded-xl ${style}`} {...rest} />
}
