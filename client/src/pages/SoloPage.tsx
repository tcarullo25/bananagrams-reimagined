import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ConnectionBanner } from '../components/ConnectionBanner'
import { GameScreen } from '../components/GameScreen'
import { ResultsButton } from '../components/ResultsView'
import { SettingsForm, defaultSetup, toRoomSettings, type SetupKind, type SetupSettings } from '../components/SettingsForm'
import { Toast } from '../components/Toast'
import { useGameRoom } from '../hooks/useGameRoom'
import { session } from '../lib/session'

const PLAYER_NAME = 'You'

/** Single player: beat the clock (Solo) or race 1–3 CPUs (a Classic room with CPU players). */
export function SoloPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const room = useGameRoom()
  const snapshot = room.state.snapshot
  const phase = snapshot?.phase

  const [kind, setKind] = useState<'clock' | 'cpu'>(() => (params.get('vs') === 'cpu' ? 'cpu' : 'clock'))
  const [setups, setSetups] = useState<Record<'clock' | 'cpu', SetupSettings>>(() => ({
    clock: defaultSetup('clock'),
    cpu: defaultSetup('cpu'),
  }))
  const setup = setups[kind]
  const [busy, setBusy] = useState(false)
  const [resuming, setResuming] = useState(() => session.soloRoom() !== null)
  const goButton = useRef<HTMLButtonElement>(null)
  const canGo = !busy && !resuming && room.ready
  // Autofocus is skipped while a button is disabled, so focus GO! once it's ready: Enter starts a game.
  useEffect(() => { if (canGo) goButton.current?.focus() }, [canGo])

  // Refreshing /solo rejoins the game in progress.
  useEffect(() => {
    if (!room.ready || !resuming) return
    const code = session.soloRoom()
    if (!code) { setResuming(false); return }
    room.join(code, PLAYER_NAME, 'Player')
      .catch(() => session.clearSoloRoom())
      .finally(() => setResuming(false))
  }, [room.ready])

  const start = async () => {
    setBusy(true)
    try {
      const settings = { ...toRoomSettings(setup, kind as SetupKind, 1), testTiles: params.get('testTiles') }
      const { code } = await room.createRoom(kind === 'clock' ? 'Solo' : 'Classic', settings)
      session.saveSoloRoom(code)
      await room.join(code, PLAYER_NAME, 'Player')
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
          <ResultsButton onClick={changeSettings}>Change settings</ResultsButton>
          <ResultsButton variant="ghost" onClick={quit}>Home</ResultsButton>
        </>}
      />
    )
  }

  return (
    <main className="min-h-dvh bg-stone-950 text-stone-100 flex flex-col items-center justify-center p-6">
      <h1 className="text-4xl font-black text-amber-300">Single player</h1>
      <div className="mt-6 grid w-full max-w-xs grid-cols-2 gap-1 rounded-xl bg-stone-800 p-1" role="radiogroup" aria-label="Opponent">
        {([['clock', '⏱ Beat the clock'], ['cpu', '🤖 Race the CPU']] as const).map(([value, label]) => (
          <button key={value} type="button" role="radio" aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={`rounded-lg py-2 text-sm font-bold ${kind === value ? 'bg-amber-400 text-stone-950' : 'text-stone-300'}`}>
            {label}
          </button>
        ))}
      </div>

      <p className="mt-4 mb-6 max-w-xs text-center text-stone-400">
        {kind === 'clock'
          ? 'Use every tile in one connected crossword, as fast as you can. Swap a tricky tile for three new ones.'
          : <>Same pool, same rules. Empty your rack to <b>DRAW</b>: everyone gets a tile. When the pool runs dry, first valid <b>DONE</b> wins.</>}
      </p>

      <SettingsForm value={setup} kind={kind} humans={1} onChange={(v) => setSetups((s) => ({ ...s, [kind]: v }))} />

      <button
        type="button"
        ref={goButton}
        onClick={start}
        disabled={!canGo}
        className="mt-8 w-full max-w-xs rounded-2xl bg-amber-400 py-4 text-2xl font-black text-stone-950 shadow-lg active:bg-amber-300 disabled:opacity-50"
      >
        {busy || resuming ? '…' : 'GO!'}
      </button>
      <button type="button" onClick={() => navigate('/')} className="mt-4 text-stone-400">Back</button>
      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} />
    </main>
  )
}
