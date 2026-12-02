import type { PlacedTileDto, RoundResultsDto } from '../lib/contracts'
import { formatClock } from '../lib/board'

interface Props {
  results: RoundResultsDto
  onPlayAgain: () => void
  onChangeSettings: () => void
  onHome: () => void
}

export function ResultsView({ results, onPlayAgain, onChangeSettings, onHome }: Props) {
  const won = results.winnerPlayerId != null
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-stone-950 p-4" role="dialog" aria-modal aria-label="Results">
      <div className="mx-auto max-w-md pt-[env(safe-area-inset-top)]">
        <h1 className="mt-6 text-center text-4xl font-black text-amber-300">{won ? 'Solved!' : 'Round over'}</h1>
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
        {results.longestWord && (
          <p className="mt-4 text-stone-300">Longest word: <span className="font-bold text-stone-50">{results.longestWord.word}</span></p>
        )}
        <div className="mt-8 grid gap-2 pb-8">
          <button type="button" onClick={onPlayAgain} className="rounded-xl bg-amber-400 py-3 text-lg font-black text-stone-950 active:bg-amber-300">Play again</button>
          <button type="button" onClick={onChangeSettings} className="rounded-xl bg-stone-800 py-3 font-bold active:bg-stone-700">Change hand size</button>
          <button type="button" onClick={onHome} className="rounded-xl py-3 font-semibold text-stone-400 active:bg-stone-900">Home</button>
        </div>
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
