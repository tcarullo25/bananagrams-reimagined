import type { Dispatch } from 'react'
import { haptics, sound } from '../design'
import type { RoomSnapshotDto } from '../lib/contracts'
import type { GameConnection } from '../lib/hub'
import { roundEndSound } from '../lib/playRules'
import { drawMessage, frozenMessage, pingMessage, rejectionMessage } from '../lib/messages'
import type { RoomEvent } from '../lib/roomState'

export interface RoomEventContext {
  dispatch: Dispatch<RoomEvent>
  /** The latest snapshot (handlers run outside React's render, so they read it through a ref). */
  snapshot: () => RoomSnapshotDto | null
  showToast: (text: string, tone?: 'error' | 'info') => void
  clearToast: () => void
  onKicked: (message: string) => void
  onClosed: (message: string) => void
}

/**
 * Wires every server → client event (DESIGN.md §8.5) to the room reducer, plus the toasts, sounds
 * and haptics that go with them. Returns a function that unsubscribes them all.
 */
export function subscribeToRoomEvents(conn: GameConnection, ctx: RoomEventContext): () => void {
  const { dispatch, snapshot, showToast } = ctx
  const nameOf = (playerId: number) => snapshot()?.players.find((p) => p.id === playerId)?.name ?? 'Someone'
  const isWatcher = () => { const s = snapshot(); return !!s && s.you.role !== 'Player' }

  const offs = [
    conn.on('RoomSnapshot', (s) => dispatch({ type: 'snapshot', snapshot: s, newRound: false, receivedAt: Date.now() })),
    conn.on('RoundStarted', (s) => {
      dispatch({ type: 'snapshot', snapshot: s, newRound: true, receivedAt: Date.now() })
      sound.play('go')
    }),
    conn.on('RackChanged', (rack) => dispatch({ type: 'rack', rack })),
    conn.on('GridChanged', (grid) => dispatch({ type: 'grid', grid })),
    conn.on('GridPatched', (patch) => dispatch({ type: 'gridPatch', patch })),
    conn.on('TvGrid', (grid) => dispatch({ type: 'tvGrid', grid })),
    conn.on('TvGridPatched', (patch) => dispatch({ type: 'tvGridPatch', patch })),
    conn.on('Scoreboard', (scoreboard) => dispatch({ type: 'scoreboard', scoreboard })),
    conn.on('PlayersChanged', (players) => dispatch({ type: 'players', players })),
    conn.on('PlayerCounts', (counts) => dispatch({ type: 'playerCounts', counts })),
    conn.on('PlayerUnfrozen', (playerId) => dispatch({ type: 'frozen', playerId, untilUtc: null })),
    conn.on('ActionAck', (id) => dispatch({ type: 'ack', id })),
    conn.on('PoolChanged', (poolCount) => dispatch({ type: 'pool', poolCount })),

    conn.on('SwapHappened', (e) => {
      dispatch({ type: 'pool', poolCount: e.poolCount })
      if (isWatcher()) showToast(`${nameOf(e.byPlayerId)} SWAP`, 'info')
      if (isWatcher() || e.byPlayerId === snapshot()?.you.playerId) sound.play('swap')
    }),
    conn.on('DrawHappened', (e) => {
      dispatch({ type: 'pool', poolCount: e.poolCount })
      dispatch({ type: 'drew', playerId: e.byPlayerId })
      const snap = snapshot()
      const partyPlayer = snap?.mode === 'Party' && snap.you.role === 'Player'
      showToast(drawMessage(e.byPlayerId === snap?.you.playerId, nameOf(e.byPlayerId), partyPlayer), 'info')
      sound.play('shff')
      haptics.play('draw')
    }),
    conn.on('TeamPing', (p) => {
      showToast(pingMessage(p.fromName, p.kind), 'info')
      if (p.kind === 'LookHere' && p.cell) dispatch({ type: 'lookHere', x: p.cell.x, y: p.cell.y, from: p.fromName })
      sound.play('ping')
      haptics.play('place')
    }),
    conn.on('PlayerFrozen', (e) => {
      dispatch({ type: 'frozen', playerId: e.playerId, untilUtc: e.untilUtc })
      const byMe = e.playerId === snapshot()?.you.playerId
      showToast(frozenMessage(byMe, nameOf(e.playerId), e.invalidWords), byMe ? 'error' : 'info')
      if (byMe) sound.play('freeze')
      else if (snapshot()?.you.role !== 'Player') sound.play('error')
    }),
    conn.on('ActionRejected', (r) => {
      dispatch({ type: 'rejected', rejection: r })
      sound.play('error')
      haptics.play('error')
      showToast(rejectionMessage(r, snapshot()?.settings.minWordLength ?? 2, snapshot()?.game?.theme?.name))
    }),
    conn.on('RoundEnded', (results) => {
      dispatch({ type: 'ended', results })
      ctx.clearToast()
      sound.play(roundEndSound(results, snapshot()))
      haptics.play('draw')
    }),
    conn.on('Kicked', (message) => ctx.onKicked(message)),
    conn.on('RoomClosed', (message) => ctx.onClosed(message)),
  ]
  return () => offs.forEach((off) => off())
}
