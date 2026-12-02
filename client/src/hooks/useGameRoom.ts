import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { displayedBoard, type BoardAction } from '../lib/board'
import type { GameModeKind, PingKind, RoomRole, RoomSettingsDto } from '../lib/contracts'
import { haptics, sound } from '../design'
import { GameConnection } from '../lib/hub'
import { rejectionMessage } from '../lib/messages'
import { initialRoomState, roomReducer } from '../lib/roomState'
import { session } from '../lib/session'

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected'

export interface Toast { id: number; text: string; tone: 'error' | 'info' }


let actionCounter = 0
const nextActionId = () => `${Date.now().toString(36)}-${(actionCounter++).toString(36)}`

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
  const joined = useRef<{ code: string; name: string; role: RoomRole } | null>(null)

  const showToast = useCallback((text: string, tone: Toast['tone'] = 'error') => {
    setToast({ id: Date.now(), text, tone })
  }, [])

  useEffect(() => {
    // One connection per mount (StrictMode mounts twice in dev; each gets its own).
    const conn = new GameConnection()
    let alive = true
    const set = (st: ConnectionStatus) => { if (alive) setStatus(st) }
    setConn(conn)
    const offs = [
      conn.on('RoomSnapshot', (s) => dispatch({ type: 'snapshot', snapshot: s, newRound: false, receivedAt: Date.now() })),
      conn.on('RoundStarted', (s) => dispatch({ type: 'snapshot', snapshot: s, newRound: true, receivedAt: Date.now() })),
      conn.on('RackChanged', (rack) => dispatch({ type: 'rack', rack })),
      conn.on('GridChanged', (grid) => dispatch({ type: 'grid', grid })),
      conn.on('SwapHappened', (e) => {
        dispatch({ type: 'pool', poolCount: e.poolCount })
        const snap = stateRef.current.snapshot
        if (snap && snap.you.role !== 'Player') {
          const who = snap.players.find((p) => p.id === e.byPlayerId)?.name ?? 'Someone'
          showToast(`${who} SWAP`, 'info')
        }
      }),
      conn.on('TvGrid', (grid) => dispatch({ type: 'tvGrid', grid })),
      conn.on('Scoreboard', (scoreboard) => dispatch({ type: 'scoreboard', scoreboard })),
      conn.on('TeamPing', (p) => {
        const text = { NeedVowel: 'needs a vowel!', NeedConsonant: 'needs a consonant!', Stuck: "is stuck!", LookHere: 'says look here!' }[p.kind]
        showToast(`${p.fromName} ${text}`, 'info')
        if (p.kind === 'LookHere' && p.cell) dispatch({ type: 'lookHere', x: p.cell.x, y: p.cell.y, from: p.fromName })
        haptics.play('place')
      }),
      conn.on('DrawHappened', (e) => {
        dispatch({ type: 'pool', poolCount: e.poolCount })
        dispatch({ type: 'drew', playerId: e.byPlayerId })
        const snap = stateRef.current.snapshot
        const me = snap?.you.playerId
        const who = snap?.players.find((p) => p.id === e.byPlayerId)?.name ?? 'Someone'
        const tvCue = snap?.mode === 'Party' && snap.you.role === 'Player' ? ' Look at the TV!' : ''
        showToast(e.byPlayerId === me ? 'DRAW! Everyone +1' : `${who} DRAW! Everyone +1.${tvCue}`, 'info')
        sound.play('shff')
        haptics.play('draw')
      }),
      conn.on('PlayersChanged', (players) => dispatch({ type: 'players', players })),
      conn.on('Kicked', (message) => {
        joined.current = null
        dispatch({ type: 'reset' })
        setKicked(message)
      }),
      conn.on('PlayerFrozen', (e) => {
        dispatch({ type: 'frozen', playerId: e.playerId, untilUtc: e.untilUtc })
        const me = stateRef.current.snapshot?.you.playerId
        const who = stateRef.current.snapshot?.players.find((p) => p.id === e.playerId)?.name ?? 'Someone'
        if (e.playerId === me) {
          const bad = e.invalidWords.length ? ` (${e.invalidWords.join(', ')})` : ''
          showToast(`Not quite${bad}. Frozen!`)
        } else {
          showToast(`${who} froze: invalid DONE`, 'info')
          if (stateRef.current.snapshot?.you.role !== 'Player') sound.play('error')
        }
      }),
      conn.on('PlayerUnfrozen', (playerId) => dispatch({ type: 'frozen', playerId, untilUtc: null })),
      conn.on('ActionAck', (id) => dispatch({ type: 'ack', id })),
      conn.on('ActionRejected', (r) => {
        dispatch({ type: 'rejected', rejection: r })
        sound.play('error')
        haptics.play('error')
        showToast(rejectionMessage(r, stateRef.current.snapshot?.settings.minWordLength ?? 2))
      }),
      conn.on('RoundEnded', (results) => {
        dispatch({ type: 'ended', results })
        setToast(null)
        haptics.play('draw')
      }),
    ]

    conn.hub.onreconnecting(() => set('reconnecting'))
    conn.hub.onreconnected(async () => {
      set('connected')
      const j = joined.current
      if (j) {
        try { await conn.joinRoom(j.code, j.name, j.role, session.token(j.code)) }
        catch (e) { showToast((e as Error).message) }
      }
    })
    conn.hub.onclose(() => set('disconnected'))

    conn.start().then(() => set('connected'), () => set('disconnected'))
    return () => {
      alive = false
      offs.forEach((off) => off())
      void conn.stop()
    }
  }, [showToast])

  const ensureStarted = useCallback(async () => {
    if (!conn) throw new Error('Still connecting…')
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

  const startRound = useCallback(
    () => (conn ? conn.startRound().catch((e: Error) => showToast(e.message)) : Promise.resolve()),
    [conn, showToast])

  const updateSettings = useCallback(
    (settings: RoomSettingsDto) => (conn ? conn.updateSettings(settings).catch((e: Error) => showToast(e.message)) : Promise.resolve()),
    [conn, showToast])
  const kick = useCallback(
    (playerId: number) => (conn ? conn.kick(playerId).catch((e: Error) => showToast(e.message)) : Promise.resolve()),
    [conn, showToast])

  const setTeam = useCallback(
    (playerId: number, team: number) => (conn ? conn.setTeam(playerId, team).catch((e: Error) => showToast(e.message)) : Promise.resolve()),
    [conn, showToast])
  const balanceTeams = useCallback(
    () => (conn ? conn.balanceTeams().catch((e: Error) => showToast(e.message)) : Promise.resolve()),
    [conn, showToast])
  const ping = useCallback((kind: PingKind, cell: { x: number; y: number } | null = null) => {
    if (!conn) return
    conn.ping(kind, cell).then(() => showToast('Sent to your team', 'info'), (e: Error) => showToast(e.message))
  }, [conn, showToast])

  /** Applies a board action optimistically and sends it. */
  const act = useCallback((action: BoardAction) => {
    if (!conn) return
    const id = nextActionId()
    dispatch({ type: 'pending', action: { id, action } })
    if (action.kind === 'place' || action.kind === 'move') {
      sound.play('clack')
      haptics.play('place')
    }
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
    ready: conn !== null, status, state, board, toast, showToast,
    clearToast: useCallback(() => setToast(null), []),
    createRoom, join, leave, startRound, act, done, draw, updateSettings, kick, kicked, setTeam, balanceTeams, ping,
  }
}
