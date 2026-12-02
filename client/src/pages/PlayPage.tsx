import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ConnectionBanner } from '../components/ConnectionBanner'
import { GameScreen, type GameRoom } from '../components/GameScreen'
import { TvView } from '../components/TvView'
import { ResultsButton } from '../components/ResultsView'
import { SettingsForm, fromRoomSettings, toRoomSettings } from '../components/SettingsForm'
import { Toast } from '../components/Toast'
import { ActionToken, Button, Icon, PlayerMarker, TableSurface, Tile } from '../design'
import type { PlayerDto } from '../lib/contracts'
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
    room.join(code, name, session.watching(code) ? 'Spectator' : 'Player').catch((e: Error) => setError(e.message))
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
        <ResultsButton onClick={() => setShowLobby(true)}>Change settings</ResultsButton>
        <ResultsButton variant="ghost" onClick={leave}>Leave room</ResultsButton>
      </> : <>
        <p className="py-3 text-center opacity-90" data-testid="waiting-vip">Waiting for {vip?.name ?? 'the VIP'} to start the next round…</p>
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
  const teamCount = snapshot.settings.teamCount ?? 0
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
    <TableSurface className="min-h-dvh flex flex-col items-center p-6 pt-10">
      {snapshot.mode === 'Party' && <p className="mb-4 rounded-lg bg-black/25 px-3 py-2 text-center font-semibold">📺 Look at the TV! Everyone's grid shows there.</p>}
      <p className="text-sm opacity-70">Room code</p>
      <div className="mt-2 flex gap-2" role="img" aria-label={`Room code ${snapshot.code.split('').join(' ')}`} data-testid="room-code" data-code={snapshot.code}>
        {snapshot.code.split('').map((c, i) => (
          <Tile key={i} letter={c} size={64} style={{ rotate: `${[-3, 2, -1, 3][i]}deg` }} />
        ))}
      </div>
      <Button onClick={share} className="mt-5">{copied ? '✓ Link copied' : 'Share invite link'}</Button>

      <section className="mt-8 w-full max-w-xs">
        <h2 className="font-semibold">Players <span className="opacity-70">({snapshot.players.length}/8)</span></h2>
        {teamCount >= 2 && (
          <div className="mt-2 grid gap-3" data-testid="lobby-teams">
            {Array.from({ length: teamCount }, (_, i) => i + 1).map((team) => (
              <div key={team} data-testid={`lobby-team-${team}`}>
                <h3 className="flex items-center gap-2 text-sm font-bold"><PlayerMarker seat={team - 1} size={16} />Team {team}</h3>
                <ul className="mt-1 grid gap-1">
                  {snapshot.players.filter((p) => p.team === team).map((p) => (
                    <TeamRow key={p.id} p={p} me={me.playerId} vipView={me.isVip} teamCount={teamCount}
                      onMove={(t) => void room.setTeam(p.id, t)} />
                  ))}
                </ul>
              </div>
            ))}
            {me.isVip && <Button onClick={() => void room.balanceTeams()}>Shuffle teams</Button>}
          </div>
        )}
        <ul className={`mt-2 grid gap-1.5 ${teamCount >= 2 ? 'sr-only' : ''}`} data-testid="lobby-players">
          {snapshot.players.map((p, seat) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg bg-black/25 px-3 py-2">
              <PlayerMarker seat={seat} size={18} title={p.isBot ? 'CPU player' : 'Player'} />
              <span className="font-semibold">{p.name}</span>
              {p.isBot && <span className="text-xs opacity-70">CPU</span>}
              {p.id === me.playerId && <span className="text-xs opacity-70">(you)</span>}
              {p.isVip && (
                <span className="flex items-center gap-1 rounded bg-action px-1.5 text-xs font-black text-ink" title="Starts the game and picks settings">
                  <Icon name="crown" /> VIP
                </span>
              )}
              {!p.connected && <span className="text-xs text-action">away</span>}
              {me.isVip && !p.isVip && (
                <button type="button" onClick={() => void room.kick(p.id)} aria-label={`Remove ${p.name}`}
                  className="ml-auto flex h-8 w-8 items-center justify-center rounded opacity-70 active:bg-black/20"><Icon name="close" /></button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 w-full max-w-xs">
        <h2 className="mb-3 font-semibold">Settings {me.isVip ? '' : <span className="text-sm font-normal opacity-70">(the VIP picks)</span>}</h2>
        <SettingsForm
          kind="online"
          humans={humans}
          readOnly={!me.isVip}
          party={snapshot.mode === 'Party'}
          value={fromRoomSettings(snapshot.settings)}
          onChange={(v) => void room.updateSettings(toRoomSettings(v, 'online', humans + v.cpuCount))}
        />
      </section>

      {me.isVip ? (
        <>
          <ActionToken variant="go" aria-label="GO!" onClick={() => void room.startRound()}
            state={enoughPlayers ? 'available' : 'disabled'} className="mt-8 w-full max-w-xs" />
          {!enoughPlayers && <p className="mt-2 text-sm opacity-70">Share the code, or add a CPU player, to start.</p>}
        </>
      ) : (
        <p className="mt-8 text-center text-lg opacity-90" data-testid="waiting-vip">Waiting for {vip?.name ?? 'the VIP'} to start…</p>
      )}
      <Button variant="ghost" onClick={onLeave} className="mt-3">Leave room</Button>
      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} />
    </TableSurface>
  )
}

function TeamRow({ p, me, vipView, teamCount, onMove }: {
  p: PlayerDto; me: number | null; vipView: boolean; teamCount: number; onMove: (team: number) => void
}) {
  return (
    <li className="flex items-center gap-2 rounded-lg bg-black/25 px-3 py-1.5" data-testid={`team-player-${p.name}`}>
      <span className="font-semibold">{p.name}</span>
      {p.id === me && <span className="text-xs opacity-70">(you)</span>}
      {p.isVip && <span className="rounded bg-action px-1.5 text-xs font-black text-ink">VIP</span>}
      {vipView && (
        <span className="ml-auto flex gap-1">
          {Array.from({ length: teamCount }, (_, i) => i + 1).filter((t) => t !== p.team).map((t) => (
            <button key={t} type="button" onClick={() => onMove(t)} aria-label={`Move ${p.name} to team ${t}`}
              className="rounded bg-black/30 px-2 text-xs font-bold active:bg-black/50">→{t}</button>
          ))}
        </span>
      )}
    </li>
  )
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <TableSurface className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="tp-display text-3xl">{title}</h1>
      <p className="opacity-80">{text}</p>
      <Link to="/join" className="tp-button mt-4">Join another room</Link>
      <Link to="/" className="tp-button" data-variant="ghost">Home</Link>
    </TableSurface>
  )
}
