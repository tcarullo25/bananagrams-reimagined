import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { displayedBoard, type BoardAction } from '../lib/board'
import type { GameModeKind, PingKind, RoomRole, RoomSettingsDto } from '../lib/contracts'
import { haptics, sound } from '../design'
import { GameConnection } from '../lib/hub'
import { initialRoomState, roomReducer } from '../lib/roomState'
import { session } from '../lib/session'
import { subscribeToRoomEvents } from './roomEvents'

/** `idle`: we closed the connection on purpose (no room to stay in); the next join or create reopens it. */
export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'idle'

export interface Toast { id: number; text: string; tone: 'error' | 'info' | 'success' }

/** Everything a screen needs from its room connection. */
export type GameRoom = ReturnType<typeof useGameRoom>

let actionCounter = 0
const nextActionId = () => `${Date.now().toString(36)}-${(actionCounter++).toString(36)}`

/** How long a hidden tab keeps its connection when it isn't mid-round. */
const HIDDEN_SLEEP_MS = 5 * 60_000

/**
 * Owns one SignalR connection and the state of the room it has joined.
 * Board actions are applied optimistically and rolled back when the server rejects them.
 */
export function useGameRoom() {
  const [conn, setConn] = useState<GameConnection | null>(null)
  const [state, dispatch] = useReducer(roomReducer, initialRoomState)
  const stateRef = useRef(state)
  stateRef.current = state
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [toast, setToast] = useState<Toast | null>(null)
  const [kicked, setKicked] = useState<string | null>(null)
  /** The server closed the room (it got too old): a message to show instead of the game. */
  const [closed, setClosed] = useState<string | null>(null)
  const joined = useRef<{ code: string; name: string; role: RoomRole } | null>(null)
  /** True while the connection is closed on purpose, so an idle tab doesn't hold the server awake. */
  const parked = useRef(false)

  const showToast = useCallback((text: string, tone: Toast['tone'] = 'error') => {
    setToast({ id: Date.now(), text, tone })
  }, [])
  const clearToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    // One connection per mount (StrictMode mounts twice in dev; each gets its own).
    const conn = new GameConnection()
    let alive = true
    const set = (st: ConnectionStatus) => { if (alive) setStatus(st) }
    setConn(conn)
    // A host that scales to zero (Cloud Run) bills while any socket is open: let go when there's no room.
    const park = () => { parked.current = true; void conn.stop() }
    // The room is gone: show why instead of the game, and let go of the connection.
    const roomGone = (message: string) => {
      joined.current = null
      dispatch({ type: 'reset' })
      setClosed(message)
      park()
    }
    const unsubscribe = subscribeToRoomEvents(conn, {
      dispatch,
      snapshot: () => stateRef.current.snapshot,
      showToast,
      clearToast: () => setToast(null),
      onKicked: (message) => {
        joined.current = null
        dispatch({ type: 'reset' })
        setKicked(message)
      },
      onClosed: roomGone,
    })

    // Back in the room after a reconnect. Someone away too long was dropped and joins as new, so keep the
    // token the server hands back (else every later reconnect would add another copy of them).
    const rejoin = async () => {
      const j = joined.current
      if (!j) { park(); return }
      try {
        const result = await conn.joinRoom(j.code, j.name, j.role, session.token(j.code))
        session.saveToken(j.code, result.playerToken)
      }
      // Rooms live in the server's memory, so a restart (every deploy) loses them all.
      catch { roomGone('This room is gone: the game server restarted. Start a new one to keep playing.') }
    }
    conn.hub.onreconnecting(() => set('reconnecting'))
    conn.hub.onreconnected(() => { set('connected'); void rejoin() })
    conn.hub.onclose(() => set(parked.current ? 'idle' : 'disconnected'))

    // Coming back to the tab (phones drop the socket in the background, and stop retrying after a
    // minute): reconnect now instead of waiting out SignalR's retry timer, or forever once it gave up.
    let resuming = false
    const resume = async () => {
      if (resuming || !joined.current || parked.current || conn.connected || document.visibilityState !== 'visible') return
      resuming = true
      try {
        set('reconnecting')
        await conn.stop() // cancels a pending automatic retry
        await conn.start()
        set('connected')
        await rejoin()
      } catch { set('disconnected') } finally { resuming = false }
    }
    const onResume = () => void resume()
    // A tab left in the background (desktop browsers keep its socket open) keeps the server up and billed. After
    // 5 minutes hidden, let go of the connection unless you're mid-round; coming back reconnects (`resume`).
    let hiddenTimer: ReturnType<typeof setTimeout> | undefined
    const sleepIfIdle = () => {
      const s = stateRef.current.snapshot
      const inRound = s?.phase === 'Playing' && s.you.role === 'Player' && s.game?.yourRack != null
      if (!inRound && conn.connected) void conn.stop()
    }
    const onVisibility = () => {
      clearTimeout(hiddenTimer)
      if (document.visibilityState === 'hidden') hiddenTimer = setTimeout(sleepIfIdle, HIDDEN_SLEEP_MS)
      else void resume()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onResume)

    conn.start().then(() => set('connected'), () => set('disconnected'))
    return () => {
      alive = false
      clearTimeout(hiddenTimer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onResume)
      unsubscribe()
      void conn.stop()
    }
  }, [showToast])

  const ensureStarted = useCallback(async () => {
    if (!conn) throw new Error('Still connecting…')
    parked.current = false
    await conn.start()
    setStatus('connected')
    return conn
  }, [conn])

  const join = useCallback(async (code: string, name: string, role: RoomRole) => {
    const c = await ensureStarted()
    const result = await c.joinRoom(code, name, role, session.token(code))
    session.saveToken(code, result.playerToken)
    joined.current = { code, name, role }
    return result
  }, [ensureStarted])

  const createRoom = useCallback(async (mode: GameModeKind, settings: RoomSettingsDto) => {
    const c = await ensureStarted()
    return c.createRoom(mode, settings)
  }, [ensureStarted])

  const leave = useCallback(async () => {
    joined.current = null
    dispatch({ type: 'reset' })
    if (conn?.connected) await conn.leaveRoom().catch(() => {})
  }, [conn])

  /** Room commands (VIP controls): errors become a toast; nothing to roll back. */
  const command = useCallback(
    (send: (c: GameConnection) => Promise<void>) => (conn ? send(conn).catch((e: Error) => showToast(e.message)) : Promise.resolve()),
    [conn, showToast])
  const startRound = useCallback(() => command((c) => c.startRound()), [command])
  const updateSettings = useCallback((settings: RoomSettingsDto) => command((c) => c.updateSettings(settings)), [command])
  const kick = useCallback((playerId: number) => command((c) => c.kick(playerId)), [command])
  /**
   * The TV only: closes the room for everyone. The answer is `RoomClosed` (see `closed`), which lets go of
   * the connection, so the call itself may then fail; only a refusal while still connected is shown.
   */
  const closeRoom = useCallback(async () => {
    if (!conn) return
    try { await conn.closeRoom() }
    catch (e) { if (!parked.current) showToast((e as Error).message) }
  }, [conn, showToast])
  /** The TV only: ends the round now, with no winner. */
  const endRound = useCallback(() => command((c) => c.endRound()), [command])
  const setTeam = useCallback((playerId: number, team: number) => command((c) => c.setTeam(playerId, team)), [command])
  const balanceTeams = useCallback(() => command((c) => c.balanceTeams()), [command])

  const ping = useCallback((kind: PingKind, cell: { x: number; y: number } | null = null) => {
    if (!conn) return
    conn.ping(kind, cell).then(() => showToast('Sent to your team', 'info'), (e: Error) => showToast(e.message))
  }, [conn, showToast])

  /** Applies a board action optimistically and sends it. */
  const act = useCallback((action: BoardAction) => {
    if (!conn) return
    const id = nextActionId()
    dispatch({ type: 'pending', action: { id, action } })
    if (action.kind === 'place' || action.kind === 'move' || action.kind === 'moveMany') {
      sound.play('clack')
      haptics.play('place')
    } else if (action.kind === 'return') sound.play('lift')
    const send = (() => {
      switch (action.kind) {
        case 'place': return conn.placeTile(id, action.tileId, action.x, action.y)
        case 'move': return conn.moveTile(id, action.tileId, action.x, action.y)
        case 'return': return conn.returnTile(id, action.tileId)
        case 'moveMany': return conn.moveTiles(id, action.moves)
        case 'swap': return conn.swap(id, action.tileId)
      }
    })()
    send.catch((e: Error) => {
      dispatch({ type: 'dropped', id })
      showToast(e.message)
    })
  }, [conn, showToast])

  /** Done and Draw aren't optimistic: the server decides, and we show "checking" until it answers. */
  const claim = useCallback((kind: 'done' | 'draw') => {
    if (!conn) return
    const id = nextActionId()
    dispatch({ type: 'done-sent', id })
    ;(kind === 'done' ? conn.done(id) : conn.draw(id)).catch((e: Error) => {
      dispatch({ type: 'dropped', id })
      showToast(e.message)
    })
  }, [conn, showToast])
  const done = useCallback(() => claim('done'), [claim])
  const draw = useCallback(() => claim('draw'), [claim])

  const board = useMemo(() => displayedBoard(state.server, state.pending), [state.server, state.pending])

  return {
    ready: conn !== null, status, state, board, toast, showToast, clearToast,
    createRoom, join, leave, startRound, act, done, draw, updateSettings, kick, endRound, closeRoom, kicked, closed, setTeam, balanceTeams, ping,
  }
}
