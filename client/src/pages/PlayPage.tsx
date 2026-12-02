import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ConnectionBanner } from '../components/ConnectionBanner'
import { GameScreen, type GameRoom } from '../components/GameScreen'
import { ResultsButton } from '../components/ResultsView'
import { SettingsForm, fromRoomSettings, toRoomSettings } from '../components/SettingsForm'
import { TileFace } from '../components/TileFace'
import { Toast } from '../components/Toast'
import { useGameRoom } from '../hooks/useGameRoom'
import { session } from '../lib/session'

/** /play/:code: an online room. Lobby → round → results → next round. */
export function PlayPage() {
  const navigate = useNavigate()
  const code = (useParams().code ?? '').toUpperCase()
  const room = useGameRoom()
  const snapshot = room.state.snapshot
  const [error, setError] = useState<string | null>(null)
  const [showLobby, setShowLobby] = useState(false)
  const name = session.name()
  const joining = useRef(false)

  // Send people without a name through /join first (it remembers the code).
  useEffect(() => { if (!name) navigate(`/join/${code}`, { replace: true }) }, [name, code, navigate])

  useEffect(() => {
    if (!room.ready || !name || joining.current) return
    joining.current = true
    room.join(code, name, 'Player').catch((e: Error) => setError(e.message))
  }, [room.ready, name, code])

  // A new round closes the between-rounds settings view.
  const round = snapshot?.game?.round
  useEffect(() => setShowLobby(false), [round])

  const leave = async () => {
    await room.leave()
    session.forget(code)
    navigate('/')
  }

  if (room.kicked) return <Message title="You were removed" text={room.kicked} />
  if (error) return <Message title="Couldn't join" text={error} />
  if (!snapshot) return <Message title="Joining…" text={`Room ${code}`} />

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
        <ResultsButton onClick={() => setShowLobby(true)}>Change settings</ResultsButton>
        <ResultsButton variant="ghost" onClick={leave}>Leave room</ResultsButton>
      </> : <>
        <p className="py-3 text-center text-stone-300" data-testid="waiting-vip">Waiting for {vip?.name ?? 'the VIP'} to start the next round…</p>
        <ResultsButton variant="ghost" onClick={leave}>Leave room</ResultsButton>
      </>}
    />
  )
}

function Lobby({ room, onLeave }: { room: GameRoom; onLeave: () => void }) {
  const snapshot = room.state.snapshot!
  const me = snapshot.you
  const humans = snapshot.players.filter((p) => !p.isBot).length
  const vip = snapshot.players.find((p) => p.isVip)
  const enoughPlayers = snapshot.players.length >= 2
  const link = `${location.origin}/join/${snapshot.code}`
  const [copied, setCopied] = useState(false)

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Tile Party', text: `Join my Tile Party room: ${snapshot.code}`, url: link }); return } catch { /* fall back */ }
    }
    await navigator.clipboard?.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <main className="min-h-dvh bg-stone-950 text-stone-100 flex flex-col items-center p-6 pt-10">
      <p className="text-sm uppercase tracking-widest text-stone-400">Room code</p>
      <div className="mt-2 flex gap-2" role="img" aria-label={`Room code ${snapshot.code.split('').join(' ')}`} data-testid="room-code" data-code={snapshot.code}>
        {snapshot.code.split('').map((c, i) => (
          <span key={i} style={{ rotate: `${[-3, 2, -1, 3][i]}deg` }}><TileFace letter={c} size={60} /></span>
        ))}
      </div>
      <button type="button" onClick={share} className="mt-4 rounded-full bg-stone-800 px-4 py-2 text-sm font-semibold active:bg-stone-700">
        {copied ? '✓ Link copied' : '🔗 Share invite link'}
      </button>

      <section className="mt-8 w-full max-w-xs">
        <h2 className="font-semibold">Players <span className="text-stone-400">({snapshot.players.length}/8)</span></h2>
        <ul className="mt-2 grid gap-1.5" data-testid="lobby-players">
          {snapshot.players.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg bg-stone-800 px-3 py-2">
              <span aria-hidden>{p.isBot ? '🤖' : '🙂'}</span>
              <span className="font-semibold">{p.name}</span>
              {p.id === me.playerId && <span className="text-xs text-stone-400">(you)</span>}
              {p.isVip && <span className="rounded bg-amber-400 px-1.5 text-xs font-black text-stone-950" title="Starts the game and picks settings">VIP</span>}
              {!p.connected && <span className="text-xs text-rose-300">away</span>}
              {me.isVip && !p.isVip && (
                <button type="button" onClick={() => void room.kick(p.id)} aria-label={`Remove ${p.name}`}
                  className="ml-auto rounded px-2 text-stone-400 active:bg-stone-700">✕</button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 w-full max-w-xs">
        <h2 className="mb-3 font-semibold">Settings {me.isVip ? '' : <span className="text-sm font-normal text-stone-400">(the VIP picks)</span>}</h2>
        <SettingsForm
          kind="online"
          humans={humans}
          readOnly={!me.isVip}
          value={fromRoomSettings(snapshot.settings)}
          onChange={(v) => void room.updateSettings(toRoomSettings(v, 'online', humans + v.cpuCount))}
        />
      </section>

      {me.isVip ? (
        <>
          <button type="button" onClick={() => void room.startRound()} disabled={!enoughPlayers}
            className="mt-8 w-full max-w-xs rounded-2xl bg-amber-400 py-4 text-2xl font-black text-stone-950 shadow-lg active:bg-amber-300 disabled:opacity-40">
            GO!
          </button>
          {!enoughPlayers && <p className="mt-2 text-sm text-stone-400">Share the code, or add a CPU player, to start.</p>}
        </>
      ) : (
        <p className="mt-8 text-center text-lg text-stone-300" data-testid="waiting-vip">Waiting for {vip?.name ?? 'the VIP'} to start…</p>
      )}
      <button type="button" onClick={onLeave} className="mt-4 text-stone-400">Leave room</button>
      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} />
    </main>
  )
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <main className="min-h-dvh bg-stone-950 text-stone-100 flex flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-3xl font-black text-amber-300">{title}</h1>
      <p className="text-stone-300">{text}</p>
      <Link to="/join" className="mt-4 rounded-xl bg-stone-800 px-5 py-3 font-bold">Join another room</Link>
      <Link to="/" className="text-stone-400">Home</Link>
    </main>
  )
}
