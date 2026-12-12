import { useLayoutEffect, useRef } from 'react'
import { Button, Icon, TableSurface, TileGrid } from '../design'
import type { RoundResultsDto, ScoreboardDto, SolitaireResultDto } from '../lib/contracts'
import { ThemeResults, THEME_MARK } from './Theme'
import { Scoreboard } from './TvView'
import { MoreRows } from './MoreRows'
import { shortList } from '../lib/roomSize'
import { formatClock } from '../lib/board'
import { iWonRound } from '../lib/playRules'

interface Props {
  results: RoundResultsDto
  me: number | null
  /** Teams: my team number, so a team win reads "Your team wins!". */
  myTeam?: number | null
  /** Solo is a race against the clock; otherwise a race against other players. */
  solo: boolean
  /** Buttons (or a waiting message) under the results; differs for solo, the VIP and everyone else. */
  actions: React.ReactNode
  /** Party rooms: points across rounds. */
  scoreboard?: ScoreboardDto | null
}

/** A big group's standings and scoreboard stop here on a phone (your own row stays), so the buttons stay near. */
const PHONE_RESULT_ROWS = 8

export function ResultsView({ results, me, myTeam = null, solo, actions, scoreboard }: Props) {
  const won = results.winnerPlayerId != null
  const teamWin = results.winnerTeam != null
  const iWon = iWonRound(results, me, myTeam)
  const coop = results.coop
  const title = coop ? (coop.completed ? 'Done together!' : "Time's up!")
    : solo ? (won ? 'Solved!' : 'Round over')
    : iWon ? (teamWin ? 'Your team wins!' : 'You win!') : won ? `${results.winnerName} wins` : 'Round over'
  const words = results.winningWords.length
  const standings = shortList([...results.tilesRemaining].sort((a, b) => a.tiles - b.tiles), PHONE_RESULT_ROWS, (t) => t.playerId === me)
  // Theme Race: the winner's theme words get the star in the word list.
  const themed = new Set(results.themeWords?.find((t) => t.playerId === results.winnerPlayerId)?.words ?? [])
  // The primary button's autoFocus scrolls it into view; start at the top so the title and score show first.
  const overlay = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { overlay.current?.scrollTo(0, 0) }, [])
  return (
    <TableSurface ref={overlay} className="fixed inset-0 z-40 overflow-y-auto p-4" role="dialog" aria-modal aria-label="Results">
      <div className="mx-auto max-w-md pt-[env(safe-area-inset-top)]">
        <h1 className="tp-display mt-6 text-center" style={{ fontSize: 44 }} data-testid="result-title">{title}</h1>
        {coop && (
          <div className="mt-3 text-center">
            <p className="text-5xl tracking-widest text-action" aria-label={`${coop.stars} of 3 stars`} data-testid="result-stars">
              {'★'.repeat(coop.stars)}<span className="opacity-30">{'★'.repeat(3 - coop.stars)}</span>
            </p>
            <p className="mt-2 text-lg" data-testid="result-coop">
              <b>{coop.tilesScored}</b> of {coop.tilesTotal} tiles{coop.completed ? ` · ${formatClock(coop.secondsLeft)} to spare` : ' in the valid part of the grid'}
            </p>
          </div>
        )}
        {won && !coop && (
          <p className="mt-2 text-center text-lg opacity-80">
            Time: <span className="font-bold tabular-nums opacity-100" data-testid="result-time">{formatClock(results.elapsedSeconds)}</span>
          </p>
        )}
        {results.solitaire && <SolitaireScore score={results.solitaire} />}
        {results.winningGrid.length > 0 && (
          <div className="mt-5 flex justify-center">
            <TileGrid tiles={results.winningGrid} width={Math.min(window.innerWidth - 32, 448)} height={340} maxCell={40}
              label={solo || iWon ? 'Your finished grid' : `${results.winnerName}'s winning grid`} />
          </div>
        )}
        {words > 0 && (
          <>
            <h2 className="mt-5 text-sm opacity-70">{words} word{words === 1 ? '' : 's'}</h2>
            <ul className="mt-2 flex flex-wrap gap-2" data-testid="result-words">
              {results.winningWords.map((w, i) => (
                <li key={i} className={`rounded-md bg-black/25 px-2.5 py-1 font-bold tracking-wide ${themed.has(w.text) ? 'text-action ring-2 ring-action' : ''}`}>
                  {themed.has(w.text) && <span aria-label="theme word">{THEME_MARK} </span>}{w.text}
                </li>
              ))}
            </ul>
          </>
        )}
        <ThemeResults results={results} me={me} limit={PHONE_RESULT_ROWS} />
        {!solo && !coop && (
          <ul className="mt-5 grid gap-1" data-testid="result-standings">
            {standings.rows.map(({ row: t }) => (
              <li key={t.playerId} className="flex justify-between rounded-md bg-black/25 px-3 py-1.5">
                <span className={t.playerId === me ? 'font-bold text-action' : ''}>{t.playerId === me ? 'You' : t.name}</span>
                <span className="tabular-nums opacity-80">{t.tiles === 0 ? 'finished' : `${t.tiles} left`}</span>
              </li>
            ))}
          </ul>
        )}
        {!solo && !coop && <MoreRows more={standings.more} />}
        {scoreboard && (
          <div className="mt-5">
            {scoreboard.matchWinnerName && (
              <p className="tp-display mb-3 text-center text-2xl" data-testid="match-winner">
                {scoreboard.matchWinnerId === me ? 'You win the match!' : `${scoreboard.matchWinnerName} wins the match!`}
              </p>
            )}
            <Scoreboard board={scoreboard} me={me} limit={PHONE_RESULT_ROWS} />
          </div>
        )}
        {results.fastestDraw && (
          <p className="mt-4 opacity-80">Fastest draw: <span className="font-bold opacity-100">
            {results.fastestDraw.playerId === me ? 'You' : results.fastestDraw.name}</span> ({results.fastestDraw.seconds.toFixed(1)} s)</p>
        )}
        {results.longestWord && (
          <p className="mt-4 opacity-80">Longest word: <span className="font-bold opacity-100">{results.longestWord.word}</span></p>
        )}
        <div className="mt-8 grid gap-2 pb-8">{actions}</div>
      </div>
    </TableSurface>
  )
}

/** A results-screen button. `primary` is the main one (give it autoFocus so Enter presses it). */
export function ResultsButton({ variant = 'secondary', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost'
}) {
  return <Button variant={variant} size={variant === 'primary' ? 'lg' : 'md'} {...rest} />
}

/** Solitaire: the big score, where it ranks, and the sum that made it. */
function SolitaireScore({ score }: { score: SolitaireResultDto }) {
  const rows: [string, number][] = [
    ['Speed', score.speedPoints],
    [`Avg word ${score.averageWordLength.toFixed(1)} letters → ×${score.wordMultiplier.toFixed(2)}`, score.wordBonus],
    [`Swaps (${score.swaps})`, -score.swapPenalty],
    [`Bad DONEs (${score.badDones})`, -score.badDonePenalty],
  ]
  return (
    <div className="mt-4 rounded-2xl bg-black/25 p-4 text-center" data-testid="solitaire-score">
      <p className="text-sm uppercase tracking-widest opacity-70">Score</p>
      <p className="tp-display text-6xl tabular-nums text-action" data-testid="score-total">{score.score.toLocaleString('en-US')}</p>
      {score.weekRank > 0 && (
        <p className="mt-1 font-bold" data-testid="score-rank">
          {score.weekRank === 1 ? <><Icon name="trophy" size={20} className="inline align-[-4px] text-action" /> Best this week!</> : `#${score.weekRank} this week`} · #{score.allTimeRank} all time
        </p>
      )}
      <dl className="mx-auto mt-3 grid max-w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-left text-sm" data-testid="score-breakdown">
        {rows.map(([label, pts]) => (
          <div key={label} className="contents">
            <dt className="opacity-80">{label}</dt>
            <dd className={`text-right font-bold tabular-nums`}>{pts > 0 ? '+' : pts < 0 ? '−' : ''}{Math.abs(pts).toLocaleString('en-US')}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
