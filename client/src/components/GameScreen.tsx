import { useCallback, useMemo, useRef, useState } from 'react'
import { ActionBar } from './ActionBar'
import { CheckWordsButton } from './CheckWordsButton'
import { KeyHelpDialog, QuitDialog, RemovePlayerDialog, ReturnAllDialog, SwapDialog } from './GameDialogs'
import { GridSurface, type GridSurfaceHandle } from './GridSurface'
import { OpponentStrip } from './OpponentStrip'
import { RoomOverlays } from './Page'
import { Rack } from './Rack'
import { ResultsView } from './ResultsView'
import { TeamPings } from './TeamPings'
import { ThemeBar } from './Theme'
import { TopBar } from './TopBar'
import { Icon, TableSurface, TileGhost, type TileGhostHandle } from '../design'
import { useAssist } from '../hooks/useAssist'
import { useFlash } from '../hooks/useFlash'
import type { GameRoom } from '../hooks/useGameRoom'
import { useKeyboardPlay } from '../hooks/useKeyboardPlay'
import { useNow } from '../hooks/useNow'
import { useTapTyping } from '../hooks/useTapTyping'
import { useTileInteraction } from '../hooks/useTileInteraction'
import { useUndo } from '../hooks/useUndo'
import { useMusic } from '../hooks/useMusic'
import { useWakeLock } from '../hooks/useWakeLock'
import { displayRack, shuffledOrder } from '../lib/board'
import { enterBlockedMessage } from '../lib/keyboard'
import { heldTargets, heldTile, playRules } from '../lib/playRules'
import { themeBlocks, themeProgress, themeShortText } from '../lib/theme'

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
  const [confirmQuit, setConfirmQuit] = useState(false)
  // The VIP tapped an opponent's card: remove them? (Gone already, e.g. they left, closes it.)
  const [removing, setRemoving] = useState<number | null>(null)
  // No custom order = A→Z (the default); otherwise the order from the last Shuffle, for this round only.
  const [shuffled, setShuffled] = useState<{ round: number | undefined; order: number[] } | null>(null)
  const rackOrder = shuffled && shuffled.round === game?.round ? shuffled.order : null
  const grid = useRef<GridSurfaceHandle>(null)
  const ghost = useRef<TileGhostHandle>(null)

  const playing = phase === 'Playing'
  const me = snapshot.you.playerId
  const toRemove = playing ? snapshot.players.find((p) => p.id === removing) : undefined
  const { onePlayer, isCoop, primary, myTeam, teammatesLeft, out } = playRules(snapshot, state.poolCount)
  const frozenFor = useFrozenSeconds(state.frozenUntilUtc, state.clockOffsetMs)
  const frozen = frozenFor > 0
  // Out of the round (Strict invalid DONE, or away too long): watch until it ends.
  const canPlay = playing && !frozen && !out
  useWakeLock(playing)
  // In-round confirmations close when the round ends (they'd only be refused, or reopen next round).
  const [wasPlaying, setWasPlaying] = useState(playing)
  if (wasPlaying !== playing) {
    setWasPlaying(playing)
    if (!playing) {
      setSwapTile(null)
      setConfirmReturnAll(false)
      setConfirmQuit(false)
    }
  }
  // At a party the TV plays the music; phones stay quiet so they don't clash with it.
  const musicHere = snapshot.mode !== 'Party'
  useMusic(playing && musicHere)
  const [lookMode, setLookMode] = useState(false)
  const lookHere = useFlash(state.lookHere, 5000)

  const { showToast } = room
  // Assist: underline invalid words live once the word list has loaded; Check does it on demand.
  const assist = useAssist(snapshot.settings, board.grid, showToast)
  // Solitaire's scores compare only if nobody gets help, so no Check there; with Assist on it's redundant.
  const canCheck = snapshot.mode !== 'Solitaire' && snapshot.settings.assist !== true

  // Teams and Co-op swap only from your own rack (the grid is shared); say so instead of a confusing refusal.
  const askSwap = (tileId: number) => {
    if ((isCoop || myTeam !== null) && !board.rack.some((t) => t.id === tileId)) room.showToast('Swap a tile from your rack.', 'info')
    else setSwapTile(tileId)
  }

  // Every placement goes through `act` so Undo knows the last one.
  const { act, canUndo, undo } = useUndo(room.act, game?.round, board.grid)

  const interaction = useTileInteraction({
    grid, board, act, enabled: canPlay,
    requestSwap: askSwap,
    onDragMove: (x, y) => ghost.current?.moveTo(x, y),
    onDragStart: () => tapTyping.stop(),
    onRackTileTap: (tile) => tapTyping.tapTile(tile.letter),
    // While spelling, tapping a placed tile spells on from it (a crossing word); otherwise it picks the tile up.
    onGridTileTap: (tile) => {
      const at = board.grid.find((t) => t.id === tile.id)
      if (lookMode || !at) return false
      // The pending tile's own square keeps it there (tile, square, tile, square); see useTapTyping.
      return tapTyping.tapCell(at) || tapTyping.tapPlaced(at)
    },
  })

  const rack = useMemo(() => displayRack(board.rack, rackOrder), [board.rack, rackOrder])
  // Holding a tile lights up where else it can go: SWAP, and the rack for placed tiles.
  const held = heldTile(interaction.selection, interaction.drag, interaction.selection?.from === 'grid' ? board.grid : board.rack)
  const targets = heldTargets(canPlay ? held : null, { poolCount: state.poolCount, oneForOne: isCoop, sharedGrid: isCoop || myTeam !== null })
  const swapLetter = useMemo(
    () => [...board.rack, ...board.grid].find((t) => t.id === swapTile)?.letter,
    [board, swapTile])

  const onSwapTap = () => {
    const pendingTile = tapTyping.takePending()
    if (pendingTile !== null) setSwapTile(pendingTile)
    else if (interaction.selection) askSwap(interaction.selection.tileId)
    else room.showToast('Drag a tile onto SWAP, or select one first.', 'info')
  }

  // Theme Race: theme words on the grid, live, and whether they're what DRAW!/DONE! is waiting for.
  const theme = game?.theme ?? null
  const themeList = useMemo(() => (theme ? new Set(theme.words) : null), [theme])
  const progress = useMemo(() => (theme && themeList ? themeProgress(board.grid, theme, themeList) : null), [theme, themeList, board.grid])
  const themeWaits = themeBlocks(theme, progress, primary)
  const themeShort = themeWaits && theme && progress ? themeShortText(theme.name, theme.wordsNeeded - progress.count) : undefined

  const primaryReady = board.rack.length === 0 && teammatesLeft === 0 && canPlay && !themeWaits
  // Why DRAW!/DONE! is greyed out, for Enter and for a tap on the token.
  const primaryBlocked = canPlay ? enterBlockedMessage({ rackLeft: board.rack.length, themeShort, teammatesLeft, together: isCoop }) : null
  const keyboard = useKeyboardPlay({
    board, rack, act, grid,
    enabled: canPlay,
    paused: swapTile !== null || confirmReturnAll || confirmQuit || toRemove !== undefined,
    primaryReady,
    primaryBlocked,
    onPrimary: () => (primary === 'DRAW!' ? room.draw() : room.done()),
    onSwapRequest: (id) => setSwapTile(id),
    onError: (text) => room.showToast(text),
    resetKey: game?.round,
  })

  const onTypingHint = useCallback(() => showToast('Tap tiles to keep spelling. Tap a letter on the grid to spell from it.', 'info'), [showToast])
  const tapTyping = useTapTyping(keyboard, { round: game?.round, enabled: canPlay, board, act, onFirstUse: onTypingHint })

  const onCellTap = useCallback((cell: { x: number; y: number }) => {
    if (lookMode) { room.ping('LookHere', cell); setLookMode(false); return }
    const sel = interaction.selection
    if (sel) {
      // A rack tile placed by tap: the cursor waits after it so the next tiles can be tapped straight in.
      const empty = !board.grid.some((t) => t.x === cell.x && t.y === cell.y)
      interaction.tapCell(cell)
      if (sel.from === 'rack' && empty) {
        if (tapTyping.available) tapTyping.placed(cell)
        else if (keyboard.active) keyboard.continueFrom(cell)
      }
    } else if (tapTyping.tapCell(cell)) {
      // moved the pending tile (see useTapTyping)
    } else if (tapTyping.available) tapTyping.start(cell)
    else if (keyboard.active) keyboard.clickCell(cell)
    else interaction.tapCell(cell)
  }, [board.grid, interaction, keyboard, lookMode, room, tapTyping])

  const returnAll = () => {
    for (const t of board.grid) act({ kind: 'return', tileId: t.id })
    setConfirmReturnAll(false)
  }

  const topBar = (
    <TopBar
      poolCount={state.poolCount}
      startedAtUtc={game?.startedAtUtc ?? null}
      clockOffsetMs={state.clockOffsetMs}
      frozenSeconds={state.results ? (state.results.coop ? state.results.coop.secondsLeft : state.results.elapsedSeconds) : null}
      endsAtUtc={game?.endsAtUtc ?? null}
      showMusic={musicHere}
      // Still in the round: quitting gives up the game, so ask first.
      onQuit={playing && !out && game?.yourRack != null ? () => setConfirmQuit(true) : onQuit}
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
        <RoomOverlays room={room} />
      </TableSurface>
    )
  }

  return (
    <main className="h-dvh bg-table flex flex-col overflow-hidden overscroll-none select-none">
      {topBar}
      {!onePlayer && <OpponentStrip players={snapshot.players} me={me} myTeam={myTeam} together={isCoop}
        onRemove={snapshot.you.isVip && playing ? (p) => setRemoving(p.id) : undefined} />}
      {theme && progress && <ThemeBar theme={theme} progress={progress} />}
      {out && playing && (
        <div className="flex items-center justify-center gap-2 bg-black/40 py-1.5 font-bold" role="status" data-testid="out">
          You're out of this round: watch the others finish
        </div>
      )}
      {frozen && (
        <div className="flex items-center justify-center gap-2 bg-player-2 py-1.5 font-bold" role="status" data-testid="frozen">
          <Icon name="snowflake" title="Frozen" /> Frozen for {frozenFor}s: fix your grid, then try DONE again
        </div>
      )}
      {/* The grid's wrapper anchors the toast slip, so it lands on the table below the opponents. */}
      <div className="relative flex min-h-0 flex-1 flex-col">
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
          invalidCells={assist.cells}
          themeCells={progress?.cells}
          onCellTap={onCellTap}
          onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'grid')}
        />
        {canPlay && canCheck && <CheckWordsButton disabled={board.grid.length === 0} onCheck={assist.check} />}
        <RoomOverlays room={room} toastOnTable />
      </div>
      {myTeam !== null && playing && !out && (
        <TeamPings onPing={(kind) => room.ping(kind)} lookMode={lookMode} onToggleLook={() => setLookMode((v) => !v)} />
      )}
      {/* Out of the round: nothing to play (the tiles went back to the pool), so no rack or DRAW! saying "All placed". */}
      {!(out && playing) && <>
        <ActionBar
          poolCount={state.poolCount}
          primary={primary}
          ready={primaryReady}
          checking={state.doneActionId !== null}
          swapHeld={targets.swap ? held : null}
          overSwap={interaction.overSwap}
          swapOneForOne={isCoop}
          onSwapTap={onSwapTap}
          onPrimary={primary === 'DRAW!' ? room.draw : room.done}
          onPrimaryBlocked={() => { if (primaryBlocked) room.showToast(primaryBlocked, 'info') }}
          primarySub={themeShort}
        />
        <Rack
          tiles={rack}
          selectedId={interaction.selection?.from === 'rack' ? interaction.selection.tileId : null}
          draggingId={interaction.drag?.from === 'rack' ? interaction.drag.tileId : null}
          canReturnAll={board.grid.length > 0 && playing}
          takeBack={targets.rack ? held : null}
          shake={state.shake}
          onTilePointerDown={(e, t) => interaction.onTilePointerDown(e, t, 'rack')}
          onRackTap={() => { interaction.tapRack(); tapTyping.stop(true) }}
          onShuffle={() => setShuffled({ round: game?.round, order: shuffledOrder(rack) })}
          onAlphabetize={() => setShuffled(null)}
          onReturnAll={() => setConfirmReturnAll(true)}
          // While tap-typing, the cursor also goes back to the square the tile left.
          canUndo={canPlay && canUndo}
          onUndo={() => { const cell = undo(); if (tapTyping.typing) tapTyping.undone(cell) }}
          onShowKeys={keyboard.active && !tapTyping.available ? () => keyboard.setShowHelp(true) : undefined}
          emptyHint={!playing || out ? undefined : themeShort ? `lay ${themeShort}` : teammatesLeft > 0 ? `waiting for ${isCoop ? 'everyone' : 'your team'} (${teammatesLeft} left)` : `press ${primary}`}
        />
      </>}

      {interaction.drag && (
        <TileGhost ref={ghost} letter={interaction.drag.letter} size={52} x={interaction.drag.x} y={interaction.drag.y} />
      )}

      {swapTile !== null && swapLetter && (
        <SwapDialog
          letter={swapLetter}
          oneForOne={isCoop}
          onCancel={() => setSwapTile(null)}
          onSwap={() => { room.act({ kind: 'swap', tileId: swapTile }); setSwapTile(null); interaction.clearSelection() }}
        />
      )}
      {confirmReturnAll && <ReturnAllDialog onReturnAll={returnAll} onCancel={() => setConfirmReturnAll(false)} />}
      {confirmQuit && <QuitDialog onePlayer={onePlayer} onQuit={onQuit} onCancel={() => setConfirmQuit(false)} />}
      {toRemove && (
        <RemovePlayerDialog name={toRemove.name} isBot={toRemove.isBot} midRound={toRemove.status === 'Active'}
          onRemove={() => { void room.kick(toRemove.id); setRemoving(null) }} onCancel={() => setRemoving(null)} />
      )}
      {keyboard.showHelp && <KeyHelpDialog oneForOne={isCoop} onClose={() => keyboard.setShowHelp(false)} />}

      {phase === 'Ended' && state.results && (
        <ResultsView results={state.results} me={me} myTeam={myTeam} solo={onePlayer} actions={resultsActions} scoreboard={state.scoreboard} />
      )}

    </main>
  )
}

/** Whole seconds left on this player's freeze (0 when not frozen), ticking while it runs. */
function useFrozenSeconds(frozenUntilUtc: string | null, clockOffsetMs: number) {
  const until = frozenUntilUtc ? Date.parse(frozenUntilUtc) : null
  const now = useNow(until !== null)
  return until !== null ? Math.ceil((until - (now + clockOffsetMs)) / 1000) : 0
}
