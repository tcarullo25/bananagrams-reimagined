import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { GameScreen } from '../components/GameScreen'
import { Page, RoomOverlays, TextField } from '../components/Page'
import { ResultsButton } from '../components/ResultsView'
import { Segmented } from '../components/Segmented'
import { SettingsForm } from '../components/SettingsForm'
import { defaultSetup, themedSetup, toRoomSettings, type SetupSettings } from '../lib/setupSettings'
import { ActionToken, Button, Icon, type IconName } from '../design'
import { useGameRoom } from '../hooks/useGameRoom'
import { session } from '../lib/session'

const PLAYER_NAME = 'You'

type Kind = 'clock' | 'cpu' | 'theme' | 'solitaire'
const KIND_LABELS: readonly (readonly [Kind, IconName, string])[] = [
  ['clock', 'clock', 'Beat the clock'], ['cpu', 'cpu', 'Race the CPU'], ['theme', 'sparkle', 'Theme Race'], ['solitaire', 'trophy', 'Solitaire'],
]
const KINDS = KIND_LABELS.map(([k, icon, text]) => [k, <><Icon name={icon} size={20} className="mx-auto mb-0.5" />{text}</>] as const)
const VS: readonly string[] = ['cpu', 'theme', 'solitaire']

/**
 * Single player: beat the clock (Solo), race 1–3 CPUs (a Classic room with CPU players), a Theme Race
 * against CPUs (the same, but grids need theme words), or Solitaire (the whole pool alone, scored).
 */
export function SoloPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const room = useGameRoom()
  const snapshot = room.state.snapshot
  const phase = snapshot?.phase

  const [kind, setKind] = useState<Kind>(() => {
    const vs = params.get('vs')
    return vs !== null && VS.includes(vs) ? (vs as Kind) : 'clock'
  })
  const [name, setName] = useState(() => session.name() ?? '')
  const [setups, setSetups] = useState<Record<'clock' | 'cpu' | 'theme', SetupSettings>>(() => ({
    clock: defaultSetup('clock'),
    cpu: defaultSetup('cpu'),
    theme: themedSetup('cpu'),
  }))
  const setup = setups[kind === 'solitaire' ? 'clock' : kind]
  const [busy, setBusy] = useState(false)
  const [resuming, setResuming] = useState(() => session.soloRoom() !== null)
  const goButton = useRef<HTMLButtonElement>(null)
  const canGo = !busy && !resuming && room.ready && (kind !== 'solitaire' || name.trim().length > 0)
  // Autofocus is skipped while a button is disabled, so focus GO! once it's ready: Enter starts a game.
  // Not while typing a name (Solitaire), or the second letter would land on the button.
  useEffect(() => {
    if (canGo && !(document.activeElement instanceof HTMLInputElement)) goButton.current?.focus()
  }, [canGo])

  // Refreshing /solo rejoins the game in progress.
  useEffect(() => {
    if (!room.ready || !resuming) return
    const code = session.soloRoom()
    if (!code) { setResuming(false); return }
    room.join(code, PLAYER_NAME, 'Player')
      .catch(() => session.clearSoloRoom())
      .finally(() => setResuming(false))
  }, [room.ready])

  // The server closed the room (rooms last up to 4 hours): back to setup, saying why.
  const { closed, showToast } = room
  useEffect(() => {
    if (!closed) return
    session.clearSoloRoom()
    showToast(closed, 'info')
  }, [closed, showToast])

  const start = async () => {
    setBusy(true)
    try {
      const testTiles = params.get('testTiles')
      const testSeed = params.get('testSeed') ? Number(params.get('testSeed')) : null
      // Solitaire's rules are fixed on the server (same for everyone on the leaderboard).
      const settings = kind === 'solitaire' ? { testTiles, testSeed }
        : { ...toRoomSettings(setup, kind === 'clock' ? 'clock' : 'cpu', 1), testTiles, testSeed }
      const { code } = await room.createRoom(kind === 'clock' ? 'Solo' : kind === 'solitaire' ? 'Solitaire' : 'Classic', settings)
      session.saveSoloRoom(code)
      if (kind === 'solitaire') session.saveName(name.trim())
      await room.join(code, kind === 'solitaire' ? name.trim() : PLAYER_NAME, 'Player')
      await room.startRound()
    } catch (e) {
      room.showToast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const changeSettings = async () => {
    await room.leave()
    session.clearSoloRoom()
  }

  const quit = async () => {
    await room.leave()
    session.clearSoloRoom()
    navigate('/')
  }

  if (snapshot && phase !== 'Lobby') {
    return (
      <GameScreen
        room={room}
        onQuit={quit}
        resultsActions={<>
          <ResultsButton variant="primary" autoFocus onClick={() => void room.startRound()}>Play again</ResultsButton>
          {snapshot.mode === 'Solitaire'
            ? <ResultsButton onClick={() => navigate(`/leaderboard?me=${room.state.results?.solitaire?.entryId ?? ''}`)}>Leaderboard</ResultsButton>
            : <ResultsButton onClick={changeSettings}>Change settings</ResultsButton>}
          <ResultsButton variant="ghost" onClick={quit}>Home</ResultsButton>
        </>}
      />
    )
  }

  return (
    <Page>
      <h1 className="tp-display text-4xl">Play solo</h1>
      <Segmented label="Opponent" className="mt-6 w-full max-w-xs" itemClassName="px-1 py-2 text-sm leading-tight"
        options={KINDS} value={kind} onChange={setKind} />

      <p className="mt-4 mb-6 max-w-xs text-center opacity-80">
        {kind === 'clock'
          ? 'Use every tile in one connected crossword, as fast as you can. Swap a tricky tile for three new ones.'
          : kind === 'theme'
            ? <>Race the CPU, with a twist: your grid needs words on the <b>theme</b> before you can finish.</>
          : kind === 'cpu'
            ? <>Same pool, same rules. Empty your rack to <b>DRAW</b>: everyone gets a tile. When the pool runs dry, first valid <b>DONE</b> wins.</>
            : <>Start with 21 tiles. Empty your rack to <b>DRAW</b> one more, until all 144 are down, then press <b>DONE</b>. Score points for speed and long words.</>}
      </p>

      {kind === 'solitaire'
        ? <SolitaireSetup name={name} onName={setName} />
        : <SettingsForm value={setup} kind={kind === 'clock' ? 'clock' : 'cpu'} humans={1} onChange={(v) => setSetups((s) => ({ ...s, [kind]: v }))} />}

      <ActionToken
        ref={goButton}
        variant="go"
        aria-label="GO!"
        onClick={start}
        state={busy || resuming ? 'busy' : canGo ? 'available' : 'disabled'}
        disabled={!canGo}
        className="mt-8 w-full max-w-xs"
      />
      <Button variant="ghost" onClick={() => navigate('/?play=solo')} className="mt-3">Back</Button>
      <RoomOverlays room={room} />
    </Page>
  )
}

/** Solitaire has no settings (everyone on the leaderboard plays the same rules): a name and how scoring works. */
function SolitaireSetup({ name, onName }: { name: string; onName: (v: string) => void }) {
  return (
    <div className="grid w-full max-w-xs gap-4">
      <TextField label="Name for the leaderboard" value={name} maxLength={16} onChange={(e) => onName(e.target.value)}
        placeholder="Your name" autoComplete="nickname" />
      <div className="rounded-xl bg-black/25 p-3 text-sm" data-testid="scoring-rules">
        <p className="font-bold">Score = speed × word length − penalties</p>
        <ul className="mt-1 grid gap-0.5 opacity-85">
          <li><b>Speed:</b> up to 3,000 (1,500 at 6 min, 1,000 at 12)</li>
          <li><b>× Word length:</b> average 3 letters ×1, 4 ×1.25, 5 ×1.5</li>
          <li><b>Swap:</b> −100 each · <b>Bad DONE:</b> −50 each</li>
        </ul>
      </div>
      <Link to="/leaderboard" className="tp-button gap-2" data-variant="ghost"><Icon name="trophy" size={20} /> Leaderboard</Link>
    </div>
  )
}
