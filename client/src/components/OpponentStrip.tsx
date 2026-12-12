import { PlayerMarker } from '../design'
import type { PlayerDto } from '../lib/contracts'
import { THEME_MARK } from './Theme'
import { isBigGroup } from '../lib/roomSize'

/**
 * Opponents as compact cards: their shape marker, name, tiles left on rack and grid size
 * (DESIGN.md §4.2). Never their letters. Seats follow the room's player order.
 */
export function OpponentStrip({ players, me, myTeam = null, together = false, onRemove }: {
  players: PlayerDto[]; me: number | null; myTeam?: number | null
  /** Co-op: everyone is on your side. */
  together?: boolean
  /** The VIP only: tapping a card offers to remove that player (it asks first). */
  onRemove?: (player: PlayerDto) => void
}) {
  // Teams: teammates first, then the other teams in order; markers show the team, not the player.
  const others = players.map((p, seat) => ({ p, seat: p.team ? p.team - 1 : seat }))
    .filter(({ p }) => p.id !== me)
    .sort((a, b) => (myTeam === null ? 0 : (a.p.team === myTeam ? 0 : a.p.team ?? 9) - (b.p.team === myTeam ? 0 : b.p.team ?? 9))
      // A big group: whoever's closest to finishing first, so the race shows without scrolling.
      || (isBigGroup(players.length) ? a.p.rackCount - b.p.rackCount : 0))
  if (others.length === 0) return null
  return (
    <div className="flex gap-2 overflow-x-auto px-3 pb-2" data-testid="opponents">
      {others.map(({ p, seat }) => {
        const Card = onRemove ? 'button' : 'div'
        return (
        <Card
          key={p.id}
          {...(onRemove && { type: 'button' as const, onClick: () => onRemove(p), title: `Tap to remove ${p.name}` })}
          className={[
            onRemove ? 'text-left active:bg-black/40' : '',
            'flex shrink-0 items-center gap-2 rounded-lg bg-black/25 px-2.5 py-1.5 text-sm',
            together || (myTeam !== null && p.team === myTeam) ? 'ring-2 ring-action' : '',
            p.status === 'Active' || p.status === 'Waiting' ? '' : 'opacity-50 line-through',
          ].join(' ')}
          data-testid={`opponent-${p.name}`}
        >
          <PlayerMarker seat={seat} size={16} title={p.isBot ? 'CPU player' : 'Player'} />
          <span className="font-semibold">{p.name}</span>
          {p.isBot && <span className="text-xs opacity-70">CPU</span>}
          {p.team != null && <span className="text-xs opacity-70">{p.team === myTeam ? 'teammate' : `team ${p.team}`}</span>}
          <span className="rounded bg-tile px-1.5 font-black text-ink tabular-nums" title="Tiles left on rack"
            aria-label={`${p.rackCount} tiles left`} data-testid="opponent-rack">
            {p.rackCount}
          </span>
          <span className="text-xs opacity-70 tabular-nums" aria-label={`${p.gridCount} tiles placed`}>▦ {p.gridCount}</span>
          {p.themeWords != null && (
            <span className="text-xs font-bold text-action tabular-nums" aria-label={`${p.themeWords} theme words`}>{THEME_MARK} {p.themeWords}</span>
          )}
          {!p.connected && <span className="text-xs text-action">reconnecting…</span>}
        </Card>
        )
      })}
    </div>
  )
}
