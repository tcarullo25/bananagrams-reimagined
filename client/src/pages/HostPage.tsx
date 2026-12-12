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
 * "New room" closes the TV's own room and mounts a fresh `HostRoom`, which creates another.
 */
export function HostPage() {
  const [generation, setGeneration] = useState(0)
  return <HostRoom key={generation} onNewRoom={() => setGeneration((g) => g + 1)} />
}

function HostRoom({ onNewRoom }: { onNewRoom: () => void }) {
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

  // The server closed the room (rooms last up to 4 hours): a refresh sets up a new one. If it closed
  // because this TV pressed "New room", set up the new one straight away.
  const closing = useRef(false)
  useEffect(() => {
    if (!room.closed) return
    session.clearHostRoom()
    if (closing.current) onNewRoom()
  }, [room.closed])
  const problem = error ?? room.closed
  // A cast tab shows someone else's room: it has no input anyway, and the room isn't the TV's to close.
  const ownRoom = !roomFromHostQuery(params.get('room'))

  if (problem || !room.state.snapshot) {
    return (
      <TableSurface tone="tv" className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center text-2xl">
        <h1 className="tp-display text-5xl">{problem ? (room.closed ? 'Room closed' : "Couldn't set up the TV") : 'Setting up the TV…'}</h1>
        {problem && <p className="opacity-80">{problem}</p>}
        <div className="flex gap-3">
          {room.closed && ownRoom && <button type="button" className="tp-button" onClick={onNewRoom}>New room</button>}
          <Link to="/" className="tp-button">Home</Link>
        </div>
      </TableSurface>
    )
  }
  // The server answers with RoomClosed, handled above.
  const newRoom = () => { closing.current = true; void room.closeRoom() }
  return <TvView room={room} onNewRoom={ownRoom ? newRoom : undefined} />
}
