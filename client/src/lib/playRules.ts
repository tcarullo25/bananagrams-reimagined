import type { RoomSnapshotDto } from './contracts'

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
