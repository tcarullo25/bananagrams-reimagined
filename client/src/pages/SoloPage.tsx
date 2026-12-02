import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ActionBar } from '../components/ActionBar'
import { Dialog, DialogButton } from '../components/Dialog'
import { GridSurface, type GridSurfaceHandle } from '../components/GridSurface'
import { Rack } from '../components/Rack'
import { OpponentStrip } from '../components/OpponentStrip'
import { ResultsView } from '../components/ResultsView'
import { TileFace } from '../components/TileFace'
import { Toast } from '../components/Toast'
import { TopBar } from '../components/TopBar'
import { useGameRoom } from '../hooks/useGameRoom'
import { useNow } from '../hooks/useNow'
import { useKeyboardPlay } from '../hooks/useKeyboardPlay'
import { useTileInteraction } from '../hooks/useTileInteraction'
import { displayRack, shuffledOrder } from '../lib/board'
import { KEY_HELP } from '../lib/keyboard'
import type { CpuDifficulty } from '../lib/contracts'
import { session } from '../lib/session'

const PLAYER_NAME = 'You'

type Opponent = 'clock' | 'cpu'
const DIFFICULTIES: { value: CpuDifficulty; label: string; blurb: string }[] = [
  { value: 'Easy', label: 'Easy', blurb: 'short words, takes its time' },
  { value: 'Medium', label: 'Medium', blurb: 'a fair fight' },
  { value: 'Hard', label: 'Hard', blurb: 'fast, long words' },
]

export function SoloPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const room = useGameRoom()
  const { state, board } = room
  const snapshot = state.snapshot
  const phase = snapshot?.phase

  const [opponent, setOpponent] = useState<Opponent>(() => (params.get('vs') === 'cpu' ? 'cpu' : 'clock'))
  const [cpuCount, setCpuCount] = useState(1)
  const [difficulty, setDifficulty] = useState<CpuDifficulty>('Medium')
  const [handSize, setHandSize] = useState(21)
  const [minWordLength, setMinWordLength] = useState(3)
  const [poolSize, setPoolSize] = useState<number | null>(null) // null = what the standard set leaves
  const players = opponent === 'cpu' ? cpuCount + 1 : 1
  const minHand = opponent === 'clock' ? 11 : 7
  const hand = Math.max(handSize, minHand)
  const standardPool = Math.max(0, 144 - hand * players)
  // Never more than the real 144 tiles, so no letter exceeds its standard count (two Qs, etc.).
  const maxPool = standardPool
  const shownPool = Math.min(poolSize ?? standardPool, maxPool)
  const [busy, setBusy] = useState(false)
  const [resuming, setResuming] = useState(() => session.soloRoom() !== null)
  const [swapTile, setSwapTile] = useState<number | null>(null)
  const [confirmReturnAll, setConfirmReturnAll] = useState(false)
  // null = A→Z (the default); a list = the custom order from the last Shuffle.
  const [rackOrder, setRackOrder] = useState<number[] | null>(null)
  const grid = useRef<GridSurfaceHandle>(null)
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
      const testTiles = params.get('testTiles')
      const { code } = opponent === 'clock'
        ? await room.createRoom('Solo', { handSize: hand, testTiles, minWordLength })
        : await room.createRoom('Classic', {
          cpuOpponents: cpuCount, cpuDifficulty: difficulty, testTiles, minWordLength, handSize: hand,
          poolSize: poolSize === null ? null : shownPool,
        })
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

  const playing = phase === 'Playing'
  const isSolo = snapshot?.mode === 'Solo'
  const me = snapshot?.you.playerId ?? null
  const frozenUntil = state.frozenUntilUtc ? Date.parse(state.frozenUntilUtc) : null
  const now = useNow(frozenUntil !== null)
  const frozenFor = frozenUntil !== null ? Math.ceil((frozenUntil - (now + state.clockOffsetMs)) / 1000) : 0
  const frozen = frozenFor > 0
  const participants = snapshot?.players.filter((p) => p.status === 'Active').length ?? 1
  const primary: 'DRAW!' | 'DONE!' = !isSolo && state.poolCount >= participants ? 'DRAW!' : 'DONE!'

  const interaction = useTileInteraction({
    grid, board, act: room.act, enabled: playing && !frozen,
    requestSwap: (id) => setSwapTile(id),
  })

  const rack = useMemo(() => displayRack(board.rack, rackOrder), [board.rack, rackOrder])
  const swapLetter = useMemo(
    () => [...board.rack, ...board.grid].find((t) => t.id === swapTile)?.letter,
    [board, swapTile])

  const onSwapTap = useCallback(() => {
    if (interaction.selection) setSwapTile(interaction.selection.tileId)
    else room.showToast('Drag a tile onto SWAP, or select one first.', 'info')
  }, [interaction.selection, room])

  const primaryReady = board.rack.length === 0 && playing && !frozen
  const keyboard = useKeyboardPlay({
    board, rack, act: room.act, grid,
    enabled: playing && !frozen,
    paused: swapTile !== null || confirmReturnAll,
    primaryReady,
    onPrimary: () => (primary === 'DRAW!' ? room.draw() : room.done()),
    onSwapRequest: (id) => setSwapTile(id),
    onError: (text) => room.showToast(text),
    resetKey: snapshot?.game?.round,
  })

  const onCellTap = useCallback((cell: { x: number; y: number }) => {
    if (interaction.selection || !keyboard.active) interaction.tapCell(cell)
    else keyboard.clickCell(cell)
  }, [interaction, keyboard])

  const returnAll = () => {
    for (const t of board.grid) room.act({ kind: 'return', tileId: t.id })
    setConfirmReturnAll(false)
  }

  // ---- Setup screen ----------------------------------------------------------------------------
  if (!snapshot || phase === 'Lobby') {
    return (
      <main className="min-h-dvh bg-stone-950 text-stone-100 flex flex-col items-center justify-center p-6">
        <h1 className="text-4xl font-black text-amber-300">Single player</h1>
        <div className="mt-6 grid w-full max-w-xs grid-cols-2 gap-1 rounded-xl bg-stone-800 p-1" role="radiogroup" aria-label="Opponent">
          {([['clock', '⏱ Beat the clock'], ['cpu', '🤖 Race the CPU']] as const).map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={opponent === value}
              onClick={() => setOpponent(value)}
              className={`rounded-lg py-2 text-sm font-bold ${opponent === value ? 'bg-amber-400 text-stone-950' : 'text-stone-300'}`}>
              {label}
            </button>
          ))}
        </div>

        {opponent === 'clock' ? (
          <>
            <p className="mt-4 max-w-xs text-center text-stone-400">
              Use every tile in one connected crossword, as fast as you can. Swap a tricky tile for three new ones.
            </p>
          </>
        ) : (
          <>
            <p className="mt-4 max-w-xs text-center text-stone-400">
              Same pool, same rules. Empty your rack to <b>DRAW</b>: everyone gets a tile. When the pool runs dry, first valid <b>DONE</b> wins.
            </p>
            <fieldset className="mt-6 w-full max-w-xs">
              <legend className="font-semibold">Opponents</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[1, 2, 3].map((n) => (
                  <button key={n} type="button" aria-pressed={cpuCount === n} onClick={() => setCpuCount(n)}
                    className={`rounded-lg py-2 font-bold ${cpuCount === n ? 'bg-sky-400 text-stone-950' : 'bg-stone-800 text-stone-300'}`}>
                    {'🤖'.repeat(n)}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="mt-5 w-full max-w-xs">
              <legend className="font-semibold">Difficulty</legend>
              <div className="mt-2 grid gap-2">
                {DIFFICULTIES.map((d) => (
                  <button key={d.value} type="button" aria-pressed={difficulty === d.value} onClick={() => setDifficulty(d.value)}
                    className={`flex justify-between rounded-lg px-3 py-2 text-left ${difficulty === d.value ? 'bg-sky-400 text-stone-950' : 'bg-stone-800 text-stone-300'}`}>
                    <span className="font-bold">{d.label}</span><span className="text-sm opacity-80">{d.blurb}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        <label className="mt-6 w-full max-w-xs">
          <span className="flex justify-between font-semibold">
            Starting tiles {opponent === 'cpu' ? 'each' : ''}<span className="tabular-nums text-amber-300" data-testid="hand-size">{hand}</span>
          </span>
          <input
            type="range" min={minHand} max={30} value={hand} aria-label="Starting tiles"
            onChange={(e) => setHandSize(Number(e.target.value))}
            className="mt-2 w-full accent-amber-400"
          />
          <span className="flex justify-between text-xs text-stone-500"><span>{minHand} · quick</span><span>30 · long</span></span>
        </label>

        {opponent === 'cpu' && (
          <label className="mt-5 w-full max-w-xs">
            <span className="flex justify-between font-semibold">
              Pool <span className="tabular-nums text-amber-300" data-testid="pool-size">{shownPool}</span>
            </span>
            <input
              type="range" min={0} max={maxPool} step={2} value={shownPool} aria-label="Pool size"
              onChange={(e) => setPoolSize(Number(e.target.value))}
              className="mt-2 w-full accent-amber-400"
            />
            <span className="flex justify-between text-xs text-stone-500">
              <span>0 · straight to DONE</span>
              {poolSize === null || shownPool === maxPool
                ? <span>all 144 tiles</span>
                : <button type="button" className="underline" onClick={() => setPoolSize(null)}>use all 144</button>}
              <span>{maxPool} · full set</span>
            </span>
            <span className="mt-1 block text-xs text-stone-500">
              The shared pile you DRAW from. Smaller games use fewer tiles with the same mix, never more than the
              144-tile set (so at most 2 Qs).
            </span>
          </label>
        )}

        <fieldset className="mt-6 w-full max-w-xs">
          <legend className="font-semibold">Shortest word</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {[2, 3].map((n) => (
              <button key={n} type="button" aria-pressed={minWordLength === n} onClick={() => setMinWordLength(n)}
                className={`rounded-lg py-2 font-bold ${minWordLength === n ? 'bg-amber-400 text-stone-950' : 'bg-stone-800 text-stone-300'}`}>
                {n} letters{n === 2 ? ' (AT, OX…)' : ''}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-stone-500">Applies to every word on the grid, crossings included{opponent === 'cpu' ? ', for the CPUs too' : ''}.</p>
        </fieldset>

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

  // ---- Game screen -----------------------------------------------------------------------------
  const game = snapshot.game
  return (
    <main className="h-dvh bg-stone-900 text-stone-100 flex flex-col overflow-hidden overscroll-none select-none">
      <TopBar
        poolCount={state.poolCount}
        startedAtUtc={game?.startedAtUtc ?? null}
        clockOffsetMs={state.clockOffsetMs}
        frozenSeconds={state.results ? state.results.elapsedSeconds : null}
        onQuit={quit}
      />
      {!isSolo && <OpponentStrip players={snapshot.players} me={me} />}
      {frozen && (
        <div className="bg-sky-700 py-1.5 text-center font-bold text-white" role="status" data-testid="frozen">
          🧊 Frozen for {frozenFor}s: fix your grid, then try DONE again
        </div>
      )}
      <GridSurface
        ref={grid}
        tiles={board.grid}
        selectedId={interaction.selection?.from === 'grid' ? interaction.selection.tileId : null}
        draggingId={interaction.drag?.from === 'grid' ? interaction.drag.tileId : null}
        hasSelection={interaction.selection !== null}
        fitKey={game?.round}
        cursor={keyboard.active && playing ? keyboard.cursor : null}
        onCellTap={onCellTap}
        onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'grid')}
      />
      <ActionBar
        poolCount={state.poolCount}
        primary={primary}
        ready={primaryReady}
        checking={state.doneActionId !== null}
        onSwapTap={onSwapTap}
        onPrimary={primary === 'DRAW!' ? room.draw : room.done}
      />
      <Rack
        tiles={rack}
        selectedId={interaction.selection?.from === 'rack' ? interaction.selection.tileId : null}
        draggingId={interaction.drag?.from === 'rack' ? interaction.drag.tileId : null}
        canReturnAll={board.grid.length > 0 && playing}
        onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'rack')}
        onRackTap={interaction.tapRack}
        onShuffle={() => setRackOrder(shuffledOrder(rack))}
        onAlphabetize={() => setRackOrder(null)}
        onReturnAll={() => setConfirmReturnAll(true)}
        onShowKeys={keyboard.active ? () => keyboard.setShowHelp(true) : undefined}
        emptyHint={playing ? `press ${primary}` : undefined}
      />

      {interaction.drag && (
        <div className="pointer-events-none fixed z-50" style={{ left: interaction.drag.x - 26, top: interaction.drag.y - 40 }}>
          <TileFace letter={interaction.drag.letter} size={52} ghost />
        </div>
      )}

      {swapTile !== null && swapLetter && (
        <Dialog
          title={`Swap ${swapLetter}?`}
          onCancel={() => setSwapTile(null)}
          actions={<>
            <DialogButton onClick={() => setSwapTile(null)}>Cancel</DialogButton>
            <DialogButton primary onClick={() => { room.act({ kind: 'swap', tileId: swapTile }); setSwapTile(null); interaction.clearSelection() }}>Swap for 3</DialogButton>
          </>}
        >
          It goes back in the pool and you get 3 random tiles.
        </Dialog>
      )}

      {confirmReturnAll && (
        <Dialog
          title="Return all tiles?"
          onCancel={() => setConfirmReturnAll(false)}
          actions={<>
            <DialogButton onClick={() => setConfirmReturnAll(false)}>Cancel</DialogButton>
            <DialogButton primary onClick={returnAll}>Return all</DialogButton>
          </>}
        >
          Every tile on your grid goes back to your rack.
        </Dialog>
      )}

      {keyboard.showHelp && (
        <Dialog
          title="Keyboard shortcuts"
          onCancel={() => keyboard.setShowHelp(false)}
          actions={<DialogButton primary onClick={() => keyboard.setShowHelp(false)}>Got it</DialogButton>}
        >
          <table className="w-full text-sm" data-testid="key-help">
            <tbody>
              {KEY_HELP.map(([k, what]) => (
                <tr key={k} className="border-t border-stone-700">
                  <td className="whitespace-nowrap py-1.5 pr-3 font-mono font-bold text-amber-200">{k}</td>
                  <td className="py-1.5 text-stone-300">{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Dialog>
      )}

      {phase === 'Ended' && state.results && (
        <ResultsView
          results={state.results}
          me={me}
          solo={isSolo}
          onPlayAgain={() => { setRackOrder(null); void room.startRound() }}
          onChangeSettings={changeSettings}
          onHome={quit}
        />
      )}

      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} />
    </main>
  )
}

function ConnectionBanner({ status }: { status: string }) {
  if (status === 'connected' || status === 'connecting') return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 bg-rose-700 py-2 text-center text-sm font-semibold text-white" role="status">
      {status === 'reconnecting' ? 'Reconnecting…' : 'Disconnected from the game server. Refresh to retry.'}
    </div>
  )
}
