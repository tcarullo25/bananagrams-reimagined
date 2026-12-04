import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActionBar } from './ActionBar'
import { ConnectionBanner } from './ConnectionBanner'
import { Dialog, DialogButton } from './Dialog'
import { GridSurface, type GridSurfaceHandle } from './GridSurface'
import { OpponentStrip } from './OpponentStrip'
import { Rack } from './Rack'
import { ResultsView } from './ResultsView'
import { Toast } from './Toast'
import { TopBar } from './TopBar'
import { Icon, TableSurface, TileGhost, type TileGhostHandle } from '../design'
import type { useGameRoom } from '../hooks/useGameRoom'
import { useKeyboardPlay } from '../hooks/useKeyboardPlay'
import { useNow } from '../hooks/useNow'
import { useTileInteraction } from '../hooks/useTileInteraction'
import { displayRack, shuffledOrder } from '../lib/board'
import { KEY_HELP } from '../lib/keyboard'
import { invalidCells, loadWords } from '../lib/assist'

export type GameRoom = ReturnType<typeof useGameRoom>

/**
 * The in-game screen, shared by single player and online rooms: top bar, opponents, grid,
 * actions and rack, plus the swap / return-all / shortcuts dialogs and the results overlay.
 */
export function GameScreen({ room, onQuit, resultsActions }: {
  room: GameRoom
  onQuit: () => void
  /** Buttons under the results (differ for solo, the VIP and everyone else). */
  resultsActions: React.ReactNode
}) {
  const { state, board } = room
  const snapshot = state.snapshot!
  const phase = snapshot.phase
  const game = snapshot.game

  const [swapTile, setSwapTile] = useState<number | null>(null)
  const [confirmReturnAll, setConfirmReturnAll] = useState(false)
  // null = A→Z (the default); a list = the custom order from the last Shuffle.
  const [rackOrder, setRackOrder] = useState<number[] | null>(null)
  const grid = useRef<GridSurfaceHandle>(null)
  const ghost = useRef<TileGhostHandle>(null)
  useEffect(() => setRackOrder(null), [game?.round])

  const playing = phase === 'Playing'
  const isSolo = snapshot.mode === 'Solo'
  // Solitaire draws like Classic but has nobody else to show.
  const onePlayer = isSolo || snapshot.mode === 'Solitaire'
  const me = snapshot.you.playerId
  const frozenUntil = state.frozenUntilUtc ? Date.parse(state.frozenUntilUtc) : null
  const now = useNow(frozenUntil !== null)
  const frozenFor = frozenUntil !== null ? Math.ceil((frozenUntil - (now + state.clockOffsetMs)) / 1000) : 0
  const frozen = frozenFor > 0
  const participants = snapshot.players.filter((p) => p.status === 'Active').length || 1
  const isCoop = snapshot.settings.coop === true
  const primary: 'DRAW!' | 'DONE!' = !isSolo && !isCoop && state.poolCount >= participants ? 'DRAW!' : 'DONE!'
  // Teams: DRAW!/DONE! also wait for every teammate's rack to be empty.
  const myTeam = snapshot.players.find((p) => p.id === me)?.team ?? null
  // Teams wait for teammates; co-op waits for everyone.
  const teammatesLeft = (myTeam === null && !isCoop) ? 0 : snapshot.players
    .filter((p) => (isCoop || p.team === myTeam) && p.id !== me && p.status === 'Active').reduce((n, p) => n + p.rackCount, 0)
  const [lookMode, setLookMode] = useState(false)
  const lookHere = useFlash(state.lookHere, 5000)

  // Assist: underline invalid words live once the word list has loaded.
  const assist = snapshot.settings.assist === true
  const [dictionary, setDictionary] = useState<Set<string> | null>(null)
  useEffect(() => {
    if (!assist || dictionary) return
    loadWords().then(setDictionary, () => room.showToast("Couldn't load the word list for Assist.", 'info'))
  }, [assist, dictionary, room])
  const badCells = useMemo(
    () => (assist && dictionary ? invalidCells(board.grid, dictionary, snapshot.settings.minWordLength ?? 2, snapshot.settings.houseWords ?? []) : null),
    [assist, dictionary, board.grid, snapshot.settings.minWordLength, snapshot.settings.houseWords])

  const interaction = useTileInteraction({
    grid, board, act: room.act, enabled: playing && !frozen,
    requestSwap: (id) => setSwapTile(id),
    onDragMove: (x, y) => ghost.current?.moveTo(x, y),
  })

  const rack = useMemo(() => displayRack(board.rack, rackOrder), [board.rack, rackOrder])
  const swapLetter = useMemo(
    () => [...board.rack, ...board.grid].find((t) => t.id === swapTile)?.letter,
    [board, swapTile])

  const onSwapTap = useCallback(() => {
    if (interaction.selection) setSwapTile(interaction.selection.tileId)
    else room.showToast('Drag a tile onto SWAP, or select one first.', 'info')
  }, [interaction.selection, room])

  const primaryReady = board.rack.length === 0 && teammatesLeft === 0 && playing && !frozen
  const keyboard = useKeyboardPlay({
    board, rack, act: room.act, grid,
    enabled: playing && !frozen,
    paused: swapTile !== null || confirmReturnAll,
    primaryReady,
    onPrimary: () => (primary === 'DRAW!' ? room.draw() : room.done()),
    onSwapRequest: (id) => setSwapTile(id),
    onError: (text) => room.showToast(text),
    resetKey: game?.round,
  })

  const onCellTap = useCallback((cell: { x: number; y: number }) => {
    if (lookMode) { room.ping('LookHere', cell); setLookMode(false); return }
    if (interaction.selection || !keyboard.active) interaction.tapCell(cell)
    else keyboard.clickCell(cell)
  }, [interaction, keyboard, lookMode, room])

  const returnAll = () => {
    for (const t of board.grid) room.act({ kind: 'return', tileId: t.id })
    setConfirmReturnAll(false)
  }

  const topBar = (
    <TopBar
      poolCount={state.poolCount}
      startedAtUtc={game?.startedAtUtc ?? null}
      clockOffsetMs={state.clockOffsetMs}
      frozenSeconds={state.results ? (state.results.coop ? state.results.coop.secondsLeft : state.results.elapsedSeconds) : null}
      endsAtUtc={game?.endsAtUtc ?? null}
      onQuit={onQuit}
    />
  )

  // Joined (or reconnected too late) while a round is running: watch until the next one.
  if (playing && game && game.yourRack === null) {
    return (
      <TableSurface className="flex h-dvh flex-col">
        {topBar}
        <OpponentStrip players={snapshot.players} me={me} />
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center" data-testid="waiting-next-round">
          <p className="tp-display text-3xl">Round in progress</p>
          <p className="mt-3 max-w-xs opacity-80">You're in! You'll be dealt in when the next round starts.</p>
        </div>
        <ConnectionBanner status={room.status} />
        <Toast toast={room.toast} onClear={room.clearToast} />
      </TableSurface>
    )
  }

  return (
    <main className="h-dvh bg-table flex flex-col overflow-hidden overscroll-none select-none">
      {topBar}
      {!onePlayer && <OpponentStrip players={snapshot.players} me={me} myTeam={myTeam} together={isCoop} />}
      {frozen && (
        <div className="flex items-center justify-center gap-2 bg-player-2 py-1.5 font-bold" role="status" data-testid="frozen">
          <Icon name="snowflake" title="Frozen" /> Frozen for {frozenFor}s: fix your grid, then try DONE again
        </div>
      )}
      <GridSurface
        ref={grid}
        tiles={board.grid}
        selectedIds={interaction.selection?.from === 'grid' ? (interaction.selection.word ?? [interaction.selection.tileId]) : []}
        draggingId={interaction.drag?.from === 'grid' ? interaction.drag.tileId : null}
        hasSelection={interaction.selection !== null}
        fitKey={game?.round}
        cursor={keyboard.active && playing ? keyboard.cursor : null}
        shake={state.shake}
        marker={lookHere}
        invalidCells={badCells}
        onCellTap={onCellTap}
        onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'grid')}
      />
      {myTeam !== null && playing && (
        <div className="flex justify-center gap-1.5 overflow-x-auto px-3.5 pt-1.5 text-sm" data-testid="pings">
          {([['NeedVowel', 'Vowel?', 'Need a vowel'], ['NeedConsonant', 'Consonant?', 'Need a consonant'], ['Stuck', 'Stuck', "I'm stuck"]] as const).map(([kind, short, full]) => (
            <button key={kind} type="button" onClick={() => room.ping(kind)} aria-label={full} title={full}
              className="shrink-0 rounded-full bg-black/25 px-3 py-1.5 font-semibold active:bg-black/40">{short}</button>
          ))}
          <button type="button" aria-pressed={lookMode} onClick={() => setLookMode((v) => !v)}
            className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${lookMode ? 'bg-action text-ink' : 'bg-black/25 active:bg-black/40'}`}>
            {lookMode ? 'Tap a spot…' : 'Look here'}
          </button>
        </div>
      )}
      <ActionBar
        poolCount={state.poolCount}
        primary={primary}
        ready={primaryReady}
        checking={state.doneActionId !== null}
        dragging={interaction.drag !== null}
        overSwap={interaction.overSwap}
        swapOneForOne={isCoop}
        onSwapTap={onSwapTap}
        onPrimary={primary === 'DRAW!' ? room.draw : room.done}
      />
      <Rack
        tiles={rack}
        selectedId={interaction.selection?.from === 'rack' ? interaction.selection.tileId : null}
        draggingId={interaction.drag?.from === 'rack' ? interaction.drag.tileId : null}
        canReturnAll={board.grid.length > 0 && playing}
        shake={state.shake}
        onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'rack')}
        onRackTap={interaction.tapRack}
        onShuffle={() => setRackOrder(shuffledOrder(rack))}
        onAlphabetize={() => setRackOrder(null)}
        onReturnAll={() => setConfirmReturnAll(true)}
        onShowKeys={keyboard.active ? () => keyboard.setShowHelp(true) : undefined}
        emptyHint={!playing ? undefined : teammatesLeft > 0 ? `waiting for ${isCoop ? 'everyone' : 'your team'} (${teammatesLeft} left)` : `press ${primary}`}
      />

      {interaction.drag && (
        <TileGhost ref={ghost} letter={interaction.drag.letter} size={52} x={interaction.drag.x} y={interaction.drag.y} />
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
                <tr key={k} className="border-t border-current/15">
                  <td className="whitespace-nowrap py-1.5 pr-3 font-bold">{k}</td>
                  <td className="py-1.5 opacity-80">{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Dialog>
      )}

      {phase === 'Ended' && state.results && (
        <ResultsView results={state.results} me={me} myTeam={myTeam} solo={onePlayer} actions={resultsActions} scoreboard={state.scoreboard} />
      )}

      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} />
    </main>
  )
}

/** Shows a value for `ms` after it changes (e.g. a teammate's "look here"), then null. */
function useFlash<T>(value: T | null, ms: number): T | null {
  const [shown, setShown] = useState<T | null>(null)
  useEffect(() => {
    if (value === null) return
    setShown(value)
    const t = setTimeout(() => setShown(null), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return shown
}
