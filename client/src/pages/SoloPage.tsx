import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ActionBar } from '../components/ActionBar'
import { Dialog, DialogButton } from '../components/Dialog'
import { GridSurface, type GridSurfaceHandle } from '../components/GridSurface'
import { Rack } from '../components/Rack'
import { ResultsView } from '../components/ResultsView'
import { TileFace } from '../components/TileFace'
import { Toast } from '../components/Toast'
import { TopBar } from '../components/TopBar'
import { useGameRoom } from '../hooks/useGameRoom'
import { useTileInteraction } from '../hooks/useTileInteraction'
import { alphabeticalOrder, orderRack, shuffledOrder } from '../lib/board'
import { session } from '../lib/session'

const PLAYER_NAME = 'You'

export function SoloPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const room = useGameRoom()
  const { state, board } = room
  const snapshot = state.snapshot
  const phase = snapshot?.phase

  const [handSize, setHandSize] = useState(21)
  const [busy, setBusy] = useState(false)
  const [resuming, setResuming] = useState(() => session.soloRoom() !== null)
  const [swapTile, setSwapTile] = useState<number | null>(null)
  const [confirmReturnAll, setConfirmReturnAll] = useState(false)
  const [rackOrder, setRackOrder] = useState<number[]>([])
  const grid = useRef<GridSurfaceHandle>(null)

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
      const { code } = await room.createRoom('Solo', { handSize, testTiles })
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
  const interaction = useTileInteraction({
    grid, board, act: room.act, enabled: playing,
    requestSwap: (id) => setSwapTile(id),
  })

  const rack = useMemo(() => orderRack(board.rack, rackOrder), [board.rack, rackOrder])
  const swapLetter = useMemo(
    () => [...board.rack, ...board.grid].find((t) => t.id === swapTile)?.letter,
    [board, swapTile])

  const onSwapTap = useCallback(() => {
    if (interaction.selection) setSwapTile(interaction.selection.tileId)
    else room.showToast('Drag a tile onto SWAP, or select one first.', 'info')
  }, [interaction.selection, room])

  const returnAll = () => {
    for (const t of board.grid) room.act({ kind: 'return', tileId: t.id })
    setConfirmReturnAll(false)
  }

  // ---- Setup screen ----------------------------------------------------------------------------
  if (!snapshot || phase === 'Lobby') {
    return (
      <main className="min-h-dvh bg-stone-950 text-stone-100 flex flex-col items-center justify-center p-6">
        <h1 className="text-4xl font-black text-amber-300">Solo</h1>
        <p className="mt-2 max-w-xs text-center text-stone-400">
          Use every tile in one connected crossword, as fast as you can. Swap a tricky tile for three new ones.
        </p>
        <label className="mt-8 w-full max-w-xs">
          <span className="flex justify-between font-semibold">Tiles <span className="tabular-nums text-amber-300">{handSize}</span></span>
          <input
            type="range" min={11} max={30} value={handSize}
            onChange={(e) => setHandSize(Number(e.target.value))}
            className="mt-2 w-full accent-amber-400"
          />
          <span className="flex justify-between text-xs text-stone-500"><span>11 · quick</span><span>30 · long</span></span>
        </label>
        <button
          type="button"
          onClick={start}
          disabled={busy || resuming || !room.ready}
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
      <GridSurface
        ref={grid}
        tiles={board.grid}
        selectedId={interaction.selection?.from === 'grid' ? interaction.selection.tileId : null}
        draggingId={interaction.drag?.from === 'grid' ? interaction.drag.tileId : null}
        hasSelection={interaction.selection !== null}
        fitKey={game?.round}
        onCellTap={interaction.tapCell}
        onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'grid')}
      />
      <ActionBar
        poolCount={state.poolCount}
        rackEmpty={board.rack.length === 0}
        checkingDone={state.doneActionId !== null}
        onSwapTap={onSwapTap}
        onDone={room.done}
      />
      <Rack
        tiles={rack}
        selectedId={interaction.selection?.from === 'rack' ? interaction.selection.tileId : null}
        draggingId={interaction.drag?.from === 'rack' ? interaction.drag.tileId : null}
        canReturnAll={board.grid.length > 0 && playing}
        onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'rack')}
        onRackTap={interaction.tapRack}
        onShuffle={() => setRackOrder(shuffledOrder(rack))}
        onAlphabetize={() => setRackOrder(alphabeticalOrder(rack))}
        onReturnAll={() => setConfirmReturnAll(true)}
      />

      {interaction.drag && (
        <div className="pointer-events-none fixed z-50" style={{ left: interaction.drag.x - 26, top: interaction.drag.y - 40 }}>
          <TileFace letter={interaction.drag.letter} size={52} ghost />
        </div>
      )}

      {swapTile !== null && swapLetter && (
        <Dialog
          title={`Swap ${swapLetter}?`}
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
          actions={<>
            <DialogButton onClick={() => setConfirmReturnAll(false)}>Cancel</DialogButton>
            <DialogButton primary onClick={returnAll}>Return all</DialogButton>
          </>}
        >
          Every tile on your grid goes back to your rack.
        </Dialog>
      )}

      {phase === 'Ended' && state.results && (
        <ResultsView
          results={state.results}
          onPlayAgain={() => { setRackOrder([]); void room.startRound() }}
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
