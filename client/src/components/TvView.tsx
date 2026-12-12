import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  Icon, LobbyCode, PlayerMarker, PlayerPanel, TableSurface, TileGrid, Toast as Slip, sound, type PanelStatus,
} from '../design'
import type { GameRoom } from '../hooks/useGameRoom'
import { useNow } from '../hooks/useNow'
import { useMusic } from '../hooks/useMusic'
import { useWakeLock } from '../hooks/useWakeLock'
import { formatClock } from '../lib/board'
import { gridOf } from '../lib/roomState'
import type { PlayerDto, RoundResultsDto, ScoreboardDto } from '../lib/contracts'
import { SMALL_ROOM, leaders, shortList } from '../lib/roomSize'
import { CastButton } from './CastButton'
import { MoreRows } from './MoreRows'
import { ConnectionBanner } from './ConnectionBanner'
import { MusicButton } from './MusicButton'
import { EndRoundButton, NewRoomButton } from './NewRoomButton'
import { ThemeResults, THEME_MARK } from './Theme'
import { Clock } from './TopBar'


/**
 * The shared big screen (DESIGN.md §4.3, §7.3): lobby with the code, QR and players; live panels of
 * every player's grid during a round (never their racks); results and the scoreboard between rounds.
 * Read-only: the VIP runs the game from their phone; the TV can only end the round or start over (`onNewRoom`).
 * Also used for phone spectators.
 */
export function TvView({ room, onLeave, onNewRoom }: { room: GameRoom; onLeave?: () => void; onNewRoom?: () => void }) {
  const { state } = room
  const snapshot = state.snapshot!
  const joinPath = `${location.host}/join`
  // The shared screen stays on all evening (a laptop or TV browser would otherwise sleep mid-party).
  useWakeLock(true)
  // Only the real TV plays music (a phone spectator stands next to it), and only during a round.
  useMusic(snapshot.phase === 'Playing' && snapshot.you.role === 'Host')

  return (
    <TableSurface tone="tv" className="flex min-h-dvh flex-col text-[clamp(16px,1.6vw,32px)]" data-testid="tv">
      <TvHeader room={room} onLeave={onLeave} onNewRoom={onNewRoom} />
      {snapshot.phase === 'Lobby' && <TvLobby room={room} joinPath={joinPath} />}
      {snapshot.phase === 'Playing' && <TvPanels room={room} />}
      {snapshot.phase === 'Ended' && <TvResults room={room} />}
      <TvTicker room={room} />
      <ConnectionBanner status={room.status} />
    </TableSurface>
  )
}

function TvHeader({ room, onLeave, onNewRoom }: { room: GameRoom; onLeave?: () => void; onNewRoom?: () => void }) {
  const { state } = room
  const snapshot = state.snapshot!
  const [soundOn, setSoundOn] = useState(sound.enabled())
  const game = snapshot.game
  return (
    <header className="flex flex-wrap items-center gap-x-[1.2em] gap-y-1 px-[1.2em] py-[0.6em]">
      {onLeave && (
        <button type="button" onClick={onLeave} aria-label="Leave room" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-black/20">
          <Icon name="close" />
        </button>
      )}
      <span className="tp-display text-[1.6em]">Tile Party</span>
      {snapshot.phase !== 'Lobby' && game && (
        <>
          <span className="flex items-center gap-2 font-bold"><Icon name="pool" title="Pool" />
            <span className="tabular-nums" data-testid="tv-pool">{state.poolCount}</span></span>
          <span className="flex items-center gap-2 font-bold"><Icon name="clock" title="Time" />
            <span className="tabular-nums">{state.results ? formatClock(state.results.coop ? state.results.coop.secondsLeft : state.results.elapsedSeconds)
              : <Clock startedAtUtc={game.startedAtUtc} offset={state.clockOffsetMs} endsAtUtc={game.endsAtUtc} />}</span></span>
          <span className="font-bold opacity-80" data-testid="tv-round">Round {game.round}</span>
          {game.theme && (
            <span className="font-bold" data-testid="tv-theme"><span className="text-action">{THEME_MARK}</span> {game.theme.name}
              <span className="font-normal opacity-80"> · {game.theme.wordsNeeded} word{game.theme.wordsNeeded === 1 ? '' : 's'} on theme</span></span>
          )}
        </>
      )}
      {/* The lobby shows the code in giant tiles already; during a round late joiners still need it. It takes the free
          space and cuts the address short (a long host name), never the code, so the buttons never wrap under it. */}
      <span className={`flex min-w-0 grow basis-0 justify-end whitespace-nowrap opacity-80 ${snapshot.phase === 'Lobby' ? 'sr-only' : 'max-[699px]:sr-only'}`}>
        <span className="min-w-0 truncate max-[1099px]:hidden">Join at <b>{location.host}/join</b>&nbsp;·&nbsp;</span>
        <span className="shrink-0">code <b className="tracking-widest" data-testid="tv-code">{snapshot.code}</b></span>
      </span>
      {/* While the join line is hidden, this pushes the buttons right. */}
      <span className={`grow ${snapshot.phase === 'Lobby' ? '' : 'min-[700px]:hidden'}`} />
      <span className="flex items-center gap-x-[1.2em]">
        {snapshot.you.role === 'Host' && snapshot.phase === 'Playing' && <EndRoundButton onEndRound={() => void room.endRound()} />}
        {onNewRoom && <NewRoomButton onNewRoom={onNewRoom} />}
        <CastButton code={snapshot.code} onError={room.showToast} round />
        {snapshot.you.role === 'Host' && <MusicButton className="bg-black/25 active:bg-black/40" />}
        <button
          type="button"
          aria-label={soundOn ? 'Mute sound' : 'Turn sound on'}
          aria-pressed={soundOn}
          onClick={() => { sound.setEnabled(!soundOn); setSoundOn(!soundOn); if (!soundOn) sound.play('clack') }}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-black/25 active:bg-black/40"
        >
          <Icon name={soundOn ? 'soundOn' : 'soundOff'} />
        </button>
      </span>
    </header>
  )
}

function TvLobby({ room, joinPath }: { room: GameRoom; joinPath: string }) {
  const snapshot = room.state.snapshot!
  const vip = snapshot.players.find((p) => p.isVip)
  const url = `${location.origin}/join/${snapshot.code}`
  const teamCount = snapshot.settings.teamCount ?? 0
  // A big group gets name chips instead of mats, so 30 names fit under the code.
  const big = snapshot.players.length > SMALL_ROOM
  return (
    <main className="flex flex-1 flex-col items-center justify-center justify-center-safe gap-[1.5em] p-[1em]">
      <LobbyCode code={snapshot.code} joinUrl={joinPath} qr={<Qr text={url} />} tileSize={Math.min(200, Math.round(window.innerWidth / (window.innerWidth < 700 ? 6 : 10)))} />
      <div className="flex flex-wrap justify-center gap-[0.6em]" data-testid="tv-lobby-players">
        {snapshot.players.length === 0 && <p className="opacity-80">Waiting for players to join…</p>}
        {teamCount >= 2
          // Teams: one column per team, every mat in the team's color (as in the round's panels).
          ? Array.from({ length: teamCount }, (_, i) => i + 1).map((team) => (
            <div key={team} className="flex min-w-[8em] flex-col items-stretch gap-[0.4em]">
              <p className="text-center font-bold opacity-90">Team {team}</p>
              {snapshot.players.filter((p) => p.team === team).map((p) => big
                ? <NameChip key={p.id} player={p} seat={team - 1} />
                : <PlayerPanel key={p.id} seat={team - 1} name={p.name} vip={p.isVip} style={{ minHeight: 0 }} />)}
            </div>
          ))
          : snapshot.players.map((p, seat) => big
            ? <NameChip key={p.id} player={p} seat={seat} />
            : <PlayerPanel key={p.id} seat={seat} name={p.name} vip={p.isVip} className="min-w-[8em]" style={{ minHeight: 0 }} />)}
      </div>
      <p className="text-center text-[1.1em] opacity-90">
        {vip ? <><b>{vip.name}</b> is the VIP and starts the game from their phone.</> : 'The first player to join is the VIP and starts the game.'}
      </p>
    </main>
  )
}

/**
 * Up to 8 panels, auto-arranged for the count (2 → side by side, 3–4 → 2×2, 5–6 → 3×2, 7–8 → 4×2). A big group
 * shows the 8 players closest to finishing and lists everyone else underneath.
 */
function TvPanels({ room }: { room: GameRoom }) {
  const { state } = room
  const snapshot = state.snapshot!
  const all = snapshot.players.filter((p) => p.status !== 'Waiting')
  // Teams: one panel per team (they share a grid), named for the team.
  const teams = [...new Set(all.map((p) => p.team).filter((t): t is number => t != null))].sort()
  const together = snapshot.settings.coop === true
  const players: PanelPlayer[] = together && all.length > 0
    ? [{ ...all[0], name: 'Everyone', isVip: false, rackCount: all.reduce((n, m) => n + m.rackCount, 0), status: 'Active', seatOverride: 1, memberIds: all.map((m) => m.id) } as PanelPlayer]
    : teams.length >= 2
    ? teams.map((t) => {
      const members = all.filter((p) => p.team === t)
      return {
        ...members[0],
        name: `Team ${t}`,
        isVip: members.some((m) => m.isVip),
        rackCount: members.reduce((n, m) => n + m.rackCount, 0),
        status: members.some((m) => m.status === 'Active') ? 'Active' : members[0].status,
        seatOverride: t - 1,
        members: members.map((m) => m.name).join(' & '),
        memberIds: members.map((m) => m.id),
      } as PanelPlayer
    })
    : all
  // Who had a panel last render, so ties keep their panel (React's "store info from previous renders").
  const [shownIds, setShownIds] = useState<number[]>([])
  const shown = players.length > SMALL_ROOM ? leaders(players.filter((p) => p.status === 'Active'), SMALL_ROOM, shownIds) : players
  const ids = shown.map((p) => p.id)
  if (ids.join() !== shownIds.join()) setShownIds(ids)
  const rest = players.length > SMALL_ROOM ? players.filter((p) => !shown.includes(p)).sort((a, b) => a.rackCount - b.rackCount) : []
  const n = shown.length
  const narrow = typeof window !== 'undefined' && window.innerWidth < 700
  const cols = narrow ? (n > 1 ? 2 : 1) : n <= 2 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 4
  const spotlight = useSpotlight(state.lastDraw)
  return (
    <>
      <main className="grid flex-1 gap-[0.8em] p-[0.8em] pt-0" style={{ gridTemplateColumns: `repeat(${Math.max(1, cols)}, minmax(0, 1fr))` }} data-testid="tv-panels">
        {shown.map((p) => (
          <Panel key={p.id} player={p} seat={p.seatOverride ?? snapshot.players.indexOf(p)} room={room}
            spotlight={spotlight !== null && (spotlight === p.id || (p.team != null && snapshot.players.find((x) => x.id === spotlight)?.team === p.team))} />
        ))}
      </main>
      {rest.length > 0 && <TvOthers players={rest} seatOf={(p) => snapshot.players.indexOf(p)} />}
    </>
  )
}

/** A big group: everyone without a panel, as name chips with tiles left (fewest first). */
function TvOthers({ players, seatOf }: { players: PlayerDto[]; seatOf: (p: PlayerDto) => number }) {
  return (
    <section className="px-[0.8em] pb-[0.8em]" aria-label="Everyone else" data-testid="tv-others">
      <p className="mb-[0.3em] text-[0.8em] font-bold opacity-80">Everyone else · fewest tiles left first</p>
      <ul className="flex flex-wrap gap-[0.4em] text-[0.75em]">
        {players.map((p) => (
          <li key={p.id}><NameChip player={p} seat={seatOf(p)} tilesLeft className={p.status === 'Active' ? '' : 'opacity-50'} /></li>
        ))}
      </ul>
    </section>
  )
}

/** A player as a small chip (big groups): marker, name, and VIP or tiles left. */
function NameChip({ player: p, seat, tilesLeft, className = '' }: { player: PlayerDto; seat: number; tilesLeft?: boolean; className?: string }) {
  return (
    <span className={`flex items-center gap-[0.4em] rounded-lg bg-black/25 px-[0.5em] py-[0.2em] ${className}`}
      data-testid={tilesLeft ? `tv-other-${p.name}` : `tv-chip-${p.name}`}>
      <PlayerMarker seat={seat} size={18} />
      <span className="font-semibold">{p.name}</span>
      {p.isVip && !tilesLeft && <span className="rounded bg-tile px-[0.35em] text-[0.8em] font-black text-ink">VIP</span>}
      {tilesLeft && <span className="rounded bg-tile px-[0.35em] font-black text-ink tabular-nums" aria-label={`${p.rackCount} tiles left`}>{p.rackCount}</span>}
    </span>
  )
}

/** A panel's player: a person, or a whole team / the Co-op table (whose one grid the TV gets under any member's id). */
type PanelPlayer = PlayerDto & { seatOverride?: number; memberIds?: number[] }

function Panel({ player, seat, room, spotlight }: { player: PanelPlayer; seat: number; room: GameRoom; spotlight: boolean }) {
  const { state } = room
  const body = useRef<HTMLDivElement>(null)
  const size = useElementSize(body)
  const frozenUntil = player.frozenUntilUtc ? Date.parse(player.frozenUntilUtc) : null
  const now = useNow(frozenUntil !== null)
  const frozenFor = frozenUntil ? Math.ceil((frozenUntil - (now + state.clockOffsetMs)) / 1000) : 0
  const status: PanelStatus = player.status === 'Removed' || player.status === 'Eliminated' ? 'left'
    : frozenFor > 0 ? 'frozen' : 'playing'
  const tiles = gridOf(state.tvGrids, player.memberIds ?? [player.id])?.tiles ?? []
  return (
    <PlayerPanel
      seat={seat}
      name={player.name}
      tilesLeft={player.rackCount}
      vip={player.isVip}
      status={status}
      // Away too long (Removed) but back to watch: out, not gone.
      statusText={status === 'frozen' ? `Frozen ${formatClock(frozenFor)}` : player.status === 'Eliminated' || player.connected ? 'Out this round' : undefined}
      spotlight={spotlight}
      className={spotlight ? 'z-10 scale-[1.03] transition-transform' : 'transition-transform'}
      data-testid={`tv-panel-${player.name}`}
      data-tiles={tiles.length}
    >
      <div ref={body} className="absolute inset-0 flex items-center justify-center">
        {size.width > 0 && <TileGrid tiles={tiles} width={size.width - 16} height={size.height - 16} maxCell={44} dots label={`${player.name}'s grid`} />}
      </div>
      {player.themeWords != null && (
        <span className="absolute top-[0.3em] right-[0.4em] rounded-md bg-black/40 px-[0.4em] font-bold text-action tabular-nums"
          aria-label={`${player.themeWords} theme words`} data-testid="tv-panel-theme">{THEME_MARK} {player.themeWords}</span>
      )}
    </PlayerPanel>
  )
}

function TvResults({ room }: { room: GameRoom }) {
  const { state } = room
  const snapshot = state.snapshot!
  const results = state.results
  const vip = snapshot.players.find((p) => p.isVip)
  if (!results) return null
  const board = state.scoreboard
  return (
    <main className="grid flex-1 items-start gap-[1.2em] p-[1.2em] md:grid-cols-[3fr_2fr]" data-testid="tv-results">
      <section className="flex flex-col items-center gap-[0.6em]">
        <h1 className="tp-display text-[2.6em]" data-testid="tv-result-title">
          {results.coop ? (results.coop.completed ? 'Done together!' : "Time's up!") : board?.matchWinnerName ? `${board.matchWinnerName} wins the match!` : results.winnerName ? `${results.winnerName} wins!` : 'Round over'}
        </h1>
        {results.winningGrid.length > 0 && (
          <TileGrid tiles={results.winningGrid} width={Math.min(900, window.innerWidth * 0.55)} height={Math.min(520, window.innerHeight * 0.5)} maxCell={64}
            label={`${results.winnerName}'s winning grid`} />
        )}
        {results.coop && (
          <p className="text-[1.4em]"><span className="text-action tracking-widest">{'★'.repeat(results.coop.stars)}<span className="opacity-30">{'★'.repeat(3 - results.coop.stars)}</span></span>
            {' '}{results.coop.tilesScored} of {results.coop.tilesTotal} tiles</p>
        )}
        <div className="flex flex-wrap justify-center gap-[1em] opacity-90">
          {results.longestWord && <span>Longest word: <b>{results.longestWord.word}</b>{results.longestWord.name ? ` (${results.longestWord.name})` : ''}</span>}
          {results.fastestDraw && <span>Fastest draw: <b>{results.fastestDraw.name}</b> ({results.fastestDraw.seconds.toFixed(1)} s)</span>}
        </div>
      </section>
      <section>
        {/* A themed round also lists theme words: both lists share the screen. */}
        {board ? <Scoreboard board={board} limit={results.themeWords ? TV_RESULT_ROWS - 4 : TV_RESULT_ROWS} />
          : <TvStandings results={results} limit={results.themeWords ? TV_RESULT_ROWS - 4 : TV_RESULT_ROWS} />}
        <ThemeResults results={results} me={null} limit={3} />
        <p className="mt-[1em] opacity-80">{vip ? <><b>{vip.name}</b> starts the next round from their phone.</> : 'Waiting for the VIP…'}</p>
      </section>
    </main>
  )
}

/** Party points: shared by the TV and the phones' results screen. */
/** Party points, best first. `limit` cuts a big group's list (the viewer's own row stays). */
export function Scoreboard({ board, me, limit = Infinity }: { board: ScoreboardDto; me?: number | null; limit?: number }) {
  const { rows, more } = shortList(board.scores, limit, (s) => s.playerId === me)
  return (
    <div data-testid="scoreboard">
      <h2 className="font-bold">Scoreboard <span className="font-normal opacity-70">· first to {board.pointsToWin}</span></h2>
      <ol className="mt-[0.4em] grid gap-[0.3em]">
        {rows.map(({ row: s, rank }) => (
          <li key={s.playerId} className={`flex items-center gap-[0.5em] rounded-lg px-[0.6em] py-[0.3em] ${s.playerId === board.matchWinnerId ? 'bg-action text-ink' : 'bg-black/25'}`}
            data-testid={`score-${s.name}`}>
            <span className="w-[1.5em] opacity-70">{rank}.</span>
            <span className="font-semibold">{s.playerId === me ? 'You' : s.name}</span>
            {s.lastRound > 0 && <span className="text-[0.8em] opacity-80">+{s.lastRound}</span>}
            <span className="ml-auto font-black tabular-nums" data-testid="score-points">{s.points}</span>
          </li>
        ))}
      </ol>
      <MoreRows more={more} />
    </div>
  )
}

/** Rows that fit under a TV's results title at 1080p; a big group's list stops there. */
const TV_RESULT_ROWS = 10

function TvStandings({ results, limit }: { results: RoundResultsDto; limit: number }) {
  const { rows, more } = shortList([...results.tilesRemaining].sort((a, b) => a.tiles - b.tiles), limit)
  return (
    <>
      <ul className="grid gap-[0.3em]">
        {rows.map(({ row: t }) => (
          <li key={t.playerId} className="flex justify-between rounded-lg bg-black/25 px-[0.6em] py-[0.3em]">
            <span>{t.name}</span><span className="tabular-nums">{t.tiles === 0 ? 'finished' : `${t.tiles} left`}</span>
          </li>
        ))}
      </ul>
      <MoreRows more={more} />
    </>
  )
}

/** The event ticker: the room's toasts as large slips. They drop at the bottom, over the emptiest part of the panels, never over a name. */
function TvTicker({ room }: { room: GameRoom }) {
  const { toast, clearToast } = room
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(clearToast, 3200)
    return () => clearTimeout(id)
  }, [toast, clearToast])
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[1em] z-50 flex justify-center px-4">
      {toast && <Slip key={toast.id} id={toast.id} size="tv" tone={toast.tone === 'error' ? 'error' : 'info'}>{toast.text}</Slip>}
    </div>
  )
}

function Qr({ text }: { text: string }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    QRCode.toString(text, { type: 'svg', margin: 0, color: { dark: '#24170E', light: '#F4E7C8' } }).then(setSvg, () => setSvg(''))
  }, [text])
  // The SVG is generated locally from our own join URL.
  return <div className="h-[clamp(120px,22vw,240px)] w-[clamp(120px,22vw,240px)] [&>svg]:h-full [&>svg]:w-full" aria-label={`QR code for ${text}`} role="img" data-testid="tv-qr"
    dangerouslySetInnerHTML={{ __html: svg }} />
}

/** Whoever just drew is spotlighted for 2.5 s. */
function useSpotlight(lastDraw: { playerId: number; n: number } | null) {
  const [id, setId] = useState<number | null>(null)
  useEffect(() => {
    if (!lastDraw) return
    setId(lastDraw.playerId)
    const t = setTimeout(() => setId(null), 2500)
    return () => clearTimeout(t)
  }, [lastDraw])
  return id
}

function useElementSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

