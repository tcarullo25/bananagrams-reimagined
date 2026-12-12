/**
 * How a room's size shapes its tiles. Mirrors src/TileParty.Server/Rooms/RoomSize.cs: up to 8 players
 * use one 144-tile set (at most 2 Qs); a big group gets one more set per 8 players and, unless the VIP
 * picks one, a pool that lasts about 7 DRAWs. Pure.
 */
export const SMALL_ROOM = 8
export const MAX_PLAYERS = 30
export const TILES_PER_SET = 144
export const BIG_GROUP_DRAWS = 7
const MAX_HAND = 30

export const isBigGroup = (players: number) => players > SMALL_ROOM
export const tileSets = (players: number) => Math.max(1, Math.ceil(players / SMALL_ROOM))
/** The most tiles a game may use: one standard set per 8 players. */
export const maxTiles = (players: number) => TILES_PER_SET * tileSets(players)
/** The biggest starting hand that still deals everyone. */
export const maxHand = (players: number) => Math.min(MAX_HAND, Math.floor(maxTiles(players) / Math.max(1, players)))
/** The most a pool can hold once everyone has their hand. */
export const maxPool = (players: number, hand: number) => Math.max(0, maxTiles(players) - hand * players)
/** The pool when the VIP hasn't picked one: every tile left (small rooms), or about 7 DRAWs (big groups). */
export const defaultPool = (players: number, hand: number) =>
  isBigGroup(players) ? Math.min(maxPool(players, hand), players * BIG_GROUP_DRAWS) : maxPool(players, hand)

/**
 * The opponents worth a TV panel when there are too many for one each: fewest tiles left first. Ties keep
 * whoever was already shown, then seat order, so panels don't flicker as counts tie and untie.
 */
export function leaders<T extends { id: number; rackCount: number }>(players: T[], max: number, shown: readonly number[] = []): T[] {
  if (players.length <= max) return players
  const rank = (p: T) => (shown.includes(p.id) ? 0 : 1)
  const picked = new Set(
    players.map((p, seat) => ({ p, seat }))
      .sort((a, b) => a.p.rackCount - b.p.rackCount || rank(a.p) - rank(b.p) || a.seat - b.seat)
      .slice(0, max).map(({ p }) => p.id),
  )
  return players.filter((p) => picked.has(p.id)) // seat order, so a panel only moves when it changes hands
}

/**
 * A long list cut to its top `limit` rows (results and scoreboards in big groups), keeping the viewer's own row
 * if it fell below the cut. Each row keeps its rank (1-based); `more` counts the rows left out.
 */
export function shortList<T>(rows: readonly T[], limit: number, isMine: (row: T) => boolean = () => false) {
  const ranked = rows.map((row, i) => ({ row, rank: i + 1 }))
  if (rows.length <= limit) return { rows: ranked, more: 0 }
  const top = ranked.slice(0, limit)
  const mine = ranked.slice(limit).find((r) => isMine(r.row))
  const shown = mine ? [...top.slice(0, limit - 1), mine] : top
  return { rows: shown, more: rows.length - shown.length }
}
