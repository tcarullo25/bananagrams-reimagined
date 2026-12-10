import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { GameScreen } from '../components/GameScreen'
import { Lobby } from '../components/Lobby'
import { Page } from '../components/Page'
import { ResultsButton } from '../components/ResultsView'
import { TvView } from '../components/TvView'
import { useGameRoom } from '../hooks/useGameRoom'
import { session } from '../lib/session'

/** /play/:code: an online room. Lobby → round → results → next round. */
export function PlayPage() {
  const code = (useParams().code ?? '').toUpperCase()
  // A fresh connection per code: Back from /play/B to /play/A must not stay in room B.
  return <PlayRoom key={code} code={code} />
}

function PlayRoom({ code }: { code: string }) {
  const navigate = useNavigate()
  const room = useGameRoom()
  const snapshot = room.state.snapshot
  const [error, setError] = useState<string | null>(null)
  // "Change settings" between rounds shows the lobby until the next round starts.
  const [lobbyForRound, setLobbyForRound] = useState<number | null>(null)
  const name = session.name()
  const joining = useRef(false)

  // Send people without a name through /join first (it remembers the code).
  useEffect(() => { if (!name) navigate(`/join/${code}`, { replace: true }) }, [name, code, navigate])

  useEffect(() => {
    if (!room.ready || !name || joining.current) return
    joining.current = true
    room.join(code, name, session.watching(code) ? 'Spectator' : 'Player').catch((e: Error) => setError(e.message))
  }, [room.ready, name, code])

  const round = snapshot?.game?.round ?? null
  const showLobby = lobbyForRound !== null && lobbyForRound === round

  const leave = async () => {
    await room.leave()
    session.forget(code)
    navigate('/')
  }

  if (room.kicked) return <Message title="You were removed" text={room.kicked} />
  if (room.closed) return <Message title="Room closed" text={room.closed} />
  if (error) return <Message title="Couldn't join" text={error} />
  if (!snapshot) return <Message title="Joining…" text={`Room ${code}`} />

  // Spectators (chose "Just watch", or the room already had 8 players) see the TV view.
  if (snapshot.you.role !== 'Player') return <TvView room={room} onLeave={leave} />

  const vip = snapshot.players.find((p) => p.isVip)
  if (snapshot.phase === 'Lobby' || (snapshot.phase === 'Ended' && showLobby)) {
    return <Lobby room={room} onLeave={leave} />
  }

  return (
    <GameScreen
      room={room}
      onQuit={leave}
      resultsActions={snapshot.you.isVip ? <>
        <ResultsButton variant="primary" autoFocus onClick={() => void room.startRound()}>Next round</ResultsButton>
        <ResultsButton onClick={() => setLobbyForRound(round)}>Change settings</ResultsButton>
        <ResultsButton variant="ghost" onClick={leave}>Leave room</ResultsButton>
      </> : <>
        <p className="py-3 text-center opacity-90" data-testid="waiting-vip">Waiting for {vip?.name ?? 'the VIP'} to start the next round…</p>
        <ResultsButton variant="ghost" onClick={leave}>Leave room</ResultsButton>
      </>}
    />
  )
}

/** Full-screen notice: removed, couldn't join, or still joining. */
function Message({ title, text }: { title: string; text: string }) {
  return (
    <Page className="gap-3 text-center">
      <h1 className="tp-display text-3xl">{title}</h1>
      <p className="opacity-80">{text}</p>
      <Link to="/join" className="tp-button mt-4">Join another room</Link>
      <Link to="/" className="tp-button" data-variant="ghost">Home</Link>
    </Page>
  )
}
