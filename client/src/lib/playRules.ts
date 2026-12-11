import type { RoomSnapshotDto, RoundResultsDto } from './contracts'

/** What the in-game screen needs to know about the rules for this player right now. */
export interface PlayRules {
  /** Beat the clock: no DRAW, no opponents. */
  isSolo: boolean
  /** Solo or Solitaire: nobody else to show. */
  onePlayer: boolean
  isCoop: boolean
  /** The big button: DRAW! while the pool covers every active player (§3.4), else DONE!. */
  primary: 'DRAW!' | 'DONE!'
  myTeam: number | null
  /** Tiles still on teammates' racks (Teams) or everyone else's (Co-op); DRAW!/DONE! waits for 0. */
  teammatesLeft: number
  /** I was in this round but am out of it (a Strict invalid DONE, or away too long): nothing I do counts. */
  out: boolean
}

export function playRules(snapshot: RoomSnapshotDto, poolCount: number): PlayRules {
  const isSolo = snapshot.mode === 'Solo'
  const isCoop = snapshot.settings.coop === true
  const me = snapshot.you.playerId
  const participants = snapshot.players.filter((p) => p.status === 'Active').length || 1
  const mine = snapshot.players.find((p) => p.id === me)
  const myTeam = mine?.team ?? null
  const teammatesLeft = (myTeam === null && !isCoop) ? 0 : snapshot.players
    .filter((p) => (isCoop || p.team === myTeam) && p.id !== me && p.status === 'Active')
    .reduce((n, p) => n + p.rackCount, 0)
  return {
    isSolo,
    onePlayer: isSolo || snapshot.mode === 'Solitaire',
    isCoop,
    primary: !isSolo && !isCoop && poolCount >= participants ? 'DRAW!' : 'DONE!',
    myTeam,
    teammatesLeft,
    out: mine?.status === 'Eliminated' || mine?.status === 'Removed',
  }
}

/**
 * A tile (or a long-pressed word) the player is holding: picked up by a tap (selected) or being dragged.
 * The places it can go besides the grid light up, so SWAP and "put it back" are easy to find.
 */
export interface Held { from: 'rack' | 'grid'; letter: string; word: boolean; by: 'tap' | 'drag' }

/** What's held right now, from the interaction's selection and drag (a drag wins; it can carry a word). */
export function heldTile(
  selection: { tileId: number; from: 'rack' | 'grid'; word?: number[] } | null,
  drag: { tileId: number; letter: string; from: 'rack' | 'grid' } | null,
  tiles: { id: number; letter: string }[],
): Held | null {
  const word = (selection?.word?.length ?? 0) > 1
  if (drag) return { from: drag.from, letter: drag.letter, word: word && selection?.tileId === drag.tileId, by: 'drag' }
  const letter = selection && tiles.find((t) => t.id === selection.tileId)?.letter
  return selection && letter ? { from: selection.from, letter, word, by: 'tap' } : null
}

/**
 * Where a held tile can go besides the grid. SWAP takes one tile (never a word), only while the pool can pay
 * for it, and on a shared grid (Teams, Co-op) only from your own rack. The rack takes back placed tiles.
 */
export function heldTargets(held: Held | null, o: { poolCount: number; oneForOne: boolean; sharedGrid: boolean }) {
  if (!held) return { swap: false, rack: false }
  return {
    swap: !held.word && (held.from === 'rack' || !o.sharedGrid) && o.poolCount >= (o.oneForOne ? 1 : 3),
    rack: held.from === 'grid',
  }
}

/** Did this player (or their team) win the round? Solo and Solitaire count a solved grid as a win. */
export function iWonRound(results: RoundResultsDto, me: number | null, myTeam: number | null): boolean {
  if (results.winnerPlayerId == null) return false
  return results.winnerTeam != null ? results.winnerTeam === myTeam : results.winnerPlayerId === me
}

/**
 * The jingle at the end of a round: a fanfare when you (or your team, or everyone in Co-op) win; on the
 * TV and for spectators, whenever anybody wins; otherwise a friendly "aww".
 */
export function roundEndSound(results: RoundResultsDto, snapshot: RoomSnapshotDto | null): 'win' | 'lose' {
  if (results.coop) return results.coop.completed ? 'win' : 'lose'
  if (!snapshot || snapshot.you.role !== 'Player') return results.winnerPlayerId != null ? 'win' : 'lose'
  const me = snapshot.you.playerId
  const myTeam = snapshot.players.find((p) => p.id === me)?.team ?? null
  return iWonRound(results, me, myTeam) ? 'win' : 'lose'
}
