import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { TvView } from '../components/TvView'
import { TableSurface } from '../design'
import { useGameRoom } from '../hooks/useGameRoom'
import { roomFromHostQuery } from '../lib/cast'
import { session } from '../lib/session'
import { DEFAULT_THEME } from '../lib/setupSettings'

/**
 * /host: open on a laptop, smart TV browser or cast tab. Creates a Party room and shows the shared
 * screen. Refreshing keeps the same room. The TV has no controls (DESIGN.md §4.3).
 * /host?room=CODE (what "Show on a TV" casts) shows that existing room instead of creating one.
 */
export function HostPage() {
  const room = useGameRoom()
  const [params] = useSearchParams()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (!room.ready || started.current) return
    started.current = true
    void (async () => {
      try {
        const cast = roomFromHostQuery(params.get('room'))
        if (cast) { await room.join(cast, 'TV', 'Host'); return }
        const existing = session.hostRoom()
        if (existing) {
          try { await room.join(existing, 'TV', 'Host'); return } catch { session.clearHostRoom() }
        }
        const { code } = await room.createRoom('Party', {
          familyFilter: true, minWordLength: 3, testTiles: params.get('testTiles'),
          theme: params.get('theme') === '1' ? DEFAULT_THEME : null,
        })
        session.saveHostRoom(code)
        await room.join(code, 'TV', 'Host')
      } catch (e) {
        setError((e as Error).message)
      }
    })()
  }, [room.ready])

  // The server closed the room (rooms last up to 4 hours): a refresh sets up a new one.
  useEffect(() => { if (room.closed) session.clearHostRoom() }, [room.closed])
  const problem = error ?? (room.closed ? `${room.closed} Refresh to set up a new room.` : null)

  if (problem || !room.state.snapshot) {
    return (
      <TableSurface tone="tv" className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center text-2xl">
        <h1 className="tp-display text-5xl">{problem ? (room.closed ? 'Room closed' : "Couldn't set up the TV") : 'Setting up the TV…'}</h1>
        {problem && <p className="opacity-80">{problem}</p>}
        <Link to="/" className="tp-button">Home</Link>
      </TableSurface>
    )
  }
  return <TvView room={room} />
}
