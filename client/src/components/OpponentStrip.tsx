import { PlayerMarker } from '../design'
import type { PlayerDto } from '../lib/contracts'

/**
 * Opponents as compact cards: their shape marker, name, tiles left on rack and grid size
 * (DESIGN.md §4.2). Never their letters. Seats follow the room's player order.
 */
export function OpponentStrip({ players, me }: { players: PlayerDto[]; me: number | null }) {
  const others = players.map((p, seat) => ({ p, seat })).filter(({ p }) => p.id !== me)
  if (others.length === 0) return null
  return (
    <div className="flex gap-2 overflow-x-auto px-3 pb-2" data-testid="opponents">
      {others.map(({ p, seat }) => (
        <div
          key={p.id}
          className={[
            'flex shrink-0 items-center gap-2 rounded-lg bg-black/25 px-2.5 py-1.5 text-sm',
            p.status === 'Active' || p.status === 'Waiting' ? '' : 'opacity-50 line-through',
          ].join(' ')}
          data-testid={`opponent-${p.name}`}
        >
          <PlayerMarker seat={seat} size={16} title={p.isBot ? 'CPU player' : 'Player'} />
          <span className="font-semibold">{p.name}</span>
          {p.isBot && <span className="text-xs opacity-70">CPU</span>}
          <span className="rounded bg-tile px-1.5 font-black text-ink tabular-nums" title="Tiles left on rack"
            aria-label={`${p.rackCount} tiles left`} data-testid="opponent-rack">
            {p.rackCount}
          </span>
          <span className="text-xs opacity-70 tabular-nums" aria-label={`${p.gridCount} tiles placed`}>▦ {p.gridCount}</span>
          {!p.connected && <span className="text-xs text-action">reconnecting…</span>}
        </div>
      ))}
    </div>
  )
}
