import { useState } from 'react'
import { Page, RoomOverlays } from './Page'
import { CastButton } from './CastButton'
import { RemovePlayerDialog } from './GameDialogs'
import { SettingsForm } from './SettingsForm'
import { ActionToken, Button, Icon, PlayerMarker, Tile } from '../design'
import type { GameRoom } from '../hooks/useGameRoom'
import type { PlayerDto } from '../lib/contracts'
import { fromRoomSettings, toRoomSettings } from '../lib/setupSettings'
import { MAX_PLAYERS, isBigGroup } from '../lib/roomSize'

/**
 * An online room between rounds: the code to share, who's here (by team when teams are on), the
 * settings (the VIP edits, everyone else sees them) and GO!.
 */
export function Lobby({ room, onLeave }: { room: GameRoom; onLeave: () => void }) {
  const snapshot = room.state.snapshot!
  const me = snapshot.you
  const humans = snapshot.players.filter((p) => !p.isBot).length
  const vip = snapshot.players.find((p) => p.isVip)
  // Away players sit the round out, so only connected ones (and CPUs) count toward starting.
  const enoughPlayers = snapshot.players.filter((p) => p.connected).length >= 2
  const teamCount = snapshot.settings.teamCount ?? 0
  const [removing, setRemoving] = useState<number | null>(null)
  const toRemove = snapshot.players.find((p) => p.id === removing)

  return (
    <Page align="top" className="pt-10">
      {snapshot.mode === 'Party' && <p className="mb-4 flex items-center gap-2 rounded-lg bg-black/25 px-3 py-2 font-semibold"><Icon name="tv" className="shrink-0" /> Look at the TV! Everyone's grid shows there.</p>}
      <RoomCode code={snapshot.code} />
      <ShareButton code={snapshot.code} />
      <CastButton code={snapshot.code} onError={room.showToast} className="mt-2" />

      <section className="mt-8 w-full max-w-xs">
        <h2 className="font-semibold">Players <span className="opacity-70">({snapshot.players.length}/{MAX_PLAYERS})</span></h2>
        {teamCount >= 2 && (
          <TeamList players={snapshot.players} teamCount={teamCount} me={me.playerId} vipView={me.isVip}
            onMove={(id, t) => void room.setTeam(id, t)} onShuffle={() => void room.balanceTeams()} />
        )}
        <PlayerList players={snapshot.players} me={me.playerId} vipView={me.isVip} hidden={teamCount >= 2}
          onKick={setRemoving} />
      </section>

      {/* Guests: the one thing to know goes above the (read-only) settings, not under them. */}
      {!me.isVip && (
        <p className="mt-6 w-full max-w-xs rounded-lg bg-black/25 px-3 py-2.5 text-center text-lg font-semibold" data-testid="waiting-vip">
          Waiting for {vip?.name ?? 'the VIP'} to start…
        </p>
      )}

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

      {me.isVip && (
        <>
          {/* Pinned to the bottom while scrolling: a big group's list and settings run several screens on a phone. */}
          <ActionToken variant="go" aria-label="GO!" onClick={() => void room.startRound()}
            state={enoughPlayers ? 'available' : 'disabled'} className="sticky bottom-3 z-10 mt-8 w-full max-w-xs" />
          {!enoughPlayers && <p className="mt-2 text-sm opacity-70">Share the code, or add a CPU player, to start.</p>}
        </>
      )}
      <Button variant="ghost" onClick={onLeave} className="mt-3">Leave room</Button>
      {toRemove && (
        <RemovePlayerDialog name={toRemove.name} isBot={toRemove.isBot} midRound={false}
          onRemove={() => { void room.kick(toRemove.id); setRemoving(null) }} onCancel={() => setRemoving(null)} />
      )}
      <RoomOverlays room={room} />
    </Page>
  )
}

function RoomCode({ code }: { code: string }) {
  return (
    <>
      <p className="text-sm opacity-70">Room code</p>
      <div className="mt-2 flex gap-2" role="img" aria-label={`Room code ${code.split('').join(' ')}`} data-testid="room-code" data-code={code}>
        {code.split('').map((c, i) => (
          <Tile key={i} letter={c} size={64} style={{ rotate: `${[-3, 2, -1, 3][i]}deg` }} />
        ))}
      </div>
    </>
  )
}

/** The system share sheet where there is one, else copies the invite link. */
function ShareButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}/join/${code}`
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Tile Party', text: `Join my Tile Party room: ${code}`, url: link }); return } catch { /* fall back */ }
    }
    await navigator.clipboard?.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return <Button onClick={share} className="mt-5">{copied ? '✓ Link copied' : 'Share invite link'}</Button>
}

/** Everyone in the room. With teams on it's still rendered for screen readers (the team lists show it visually). */
function PlayerList({ players, me, vipView, hidden, onKick }: {
  players: PlayerDto[]; me: number | null; vipView: boolean; hidden: boolean; onKick: (playerId: number) => void
}) {
  // A big group takes two columns (half the scrolling on a phone): your own row spans both, others show VIP as its crown.
  const big = isBigGroup(players.length)
  return (
    <ul className={`mt-2 grid gap-1.5 ${big ? 'grid-cols-2' : ''} ${hidden ? 'sr-only' : ''}`} data-testid="lobby-players">
      {players.map((p, seat) => (
        <li key={p.id} className={`flex min-w-0 items-center gap-2 rounded-lg bg-black/25 px-3 py-2 ${big && p.id === me ? 'col-span-2' : ''}`}>
          <PlayerMarker seat={seat} size={18} title={p.isBot ? 'CPU player' : 'Player'} />
          <span className="min-w-[3.5ch] truncate font-semibold">{p.name}</span>
          {p.isBot && <span className="text-xs opacity-70">CPU</span>}
          {p.id === me && <span className="shrink-0 text-xs opacity-70">(you)</span>}
          {p.isVip && (
            <span className="flex shrink-0 items-center gap-1 rounded bg-action px-1.5 text-xs font-black text-ink" title="Starts the game and picks settings">
              <Icon name="crown" />{big && p.id !== me ? <span className="sr-only">VIP</span> : ' VIP'}
            </span>
          )}
          {!p.connected && <span className="text-xs text-action">away</span>}
          {vipView && !p.isVip && (
            <button type="button" onClick={() => onKick(p.id)} aria-label={`Remove ${p.name}`}
              className="ml-auto flex h-8 w-8 items-center justify-center rounded opacity-70 active:bg-black/20"><Icon name="close" /></button>
          )}
        </li>
      ))}
    </ul>
  )
}

function TeamList({ players, teamCount, me, vipView, onMove, onShuffle }: {
  players: PlayerDto[]; teamCount: number; me: number | null; vipView: boolean
  onMove: (playerId: number, team: number) => void; onShuffle: () => void
}) {
  return (
    <div className="mt-2 grid gap-3" data-testid="lobby-teams">
      {Array.from({ length: teamCount }, (_, i) => i + 1).map((team) => (
        <div key={team} data-testid={`lobby-team-${team}`}>
          <h3 className="flex items-center gap-2 text-sm font-bold"><PlayerMarker seat={team - 1} size={16} />Team {team}</h3>
          <ul className="mt-1 grid gap-1">
            {players.filter((p) => p.team === team).map((p) => (
              <TeamRow key={p.id} p={p} me={me} vipView={vipView} teamCount={teamCount} onMove={(t) => onMove(p.id, t)} />
            ))}
            {!players.some((p) => p.team === team) && <li className="px-3 py-1.5 text-sm opacity-60">Nobody yet</li>}
          </ul>
        </div>
      ))}
      {vipView && <Button onClick={onShuffle}>Shuffle teams</Button>}
    </div>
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
              className="flex min-h-9 min-w-9 items-center justify-center rounded-md bg-black/30 px-2 text-sm font-bold active:bg-black/50">→ {t}</button>
          ))}
        </span>
      )}
    </li>
  )
}
