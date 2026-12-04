import { Link } from 'react-router'
import { TableSurface, Tile } from '../design'

export function Landing() {
  return (
    <TableSurface className="min-h-dvh flex flex-col items-center justify-center-safe p-6">
      <div className="flex gap-2" aria-hidden>
        {'TILE'.split('').map((c, i) => (
          <Tile key={i} letter={c} size={56} style={{ rotate: `${[-6, 3, -2, 5][i]}deg` }} />
        ))}
      </div>
      <h1 className="tp-display mt-5 text-5xl">Tile Party</h1>
      <p className="mt-3 max-w-xs text-center opacity-80">
        Grab a rack of letters and race to build a crossword from every one. Solo, against the CPU, with friends, or on the TV.
      </p>

      <nav className="mt-10 grid w-full max-w-xs gap-3">
        <Link to="/solo" className="tp-button" data-variant="primary" data-size="lg">Play solo</Link>
        <Link to="/solo?vs=cpu" className="tp-button" data-size="lg">Race the CPU</Link>
        <Link to="/solo?vs=solitaire" className="tp-button" data-size="lg">Solitaire</Link>
        <Link to="/join" className="tp-button" data-size="lg">Play with friends</Link>
        <Link to="/host" className="tp-button" data-size="lg">Host on a TV</Link>
      </nav>
      <nav className="mt-6 flex gap-2" aria-label="More">
        <Link to="/how-to-play" className="tp-button" data-variant="ghost">How to play</Link>
        <Link to="/leaderboard" className="tp-button" data-variant="ghost">Leaderboard</Link>
        <Link to="/settings" className="tp-button" data-variant="ghost">Settings</Link>
      </nav>
    </TableSurface>
  )
}
