import { Link } from 'react-router'
import { TableSurface, Tile } from '../design'

export function NotFoundPage() {
  return (
    <TableSurface className="min-h-dvh flex flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="flex gap-1.5" aria-hidden>
        {[...'OOPS'].map((c, i) => <Tile key={i} letter={c} size={52} style={{ rotate: `${[-5, 3, -2, 6][i]}deg` }} />)}
      </div>
      <h1 className="tp-display text-4xl">Nothing here</h1>
      <p className="opacity-80">That page doesn't exist. If you were joining a game, check the room code.</p>
      <div className="flex gap-2">
        <Link to="/join" className="tp-button">Join a room</Link>
        <Link to="/" className="tp-button" data-variant="primary">Home</Link>
      </div>
    </TableSurface>
  )
}
