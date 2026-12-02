import type { PlayerDto } from '../lib/contracts'

/** Opponents as compact cards: name, tiles left on rack, grid size (DESIGN.md §4.2). Never their letters. */
export function OpponentStrip({ players, me }: { players: PlayerDto[]; me: number | null }) {
  const others = players.filter((p) => p.id !== me)
  if (others.length === 0) return null
  return (
    <div className="flex gap-2 overflow-x-auto bg-stone-950 px-3 pb-2" data-testid="opponents">
      {others.map((p) => (
        <div
          key={p.id}
          className={[
            'flex shrink-0 items-center gap-2 rounded-lg bg-stone-800 px-2.5 py-1.5 text-sm',
            p.status === 'Active' || p.status === 'Waiting' ? '' : 'opacity-50 line-through',
          ].join(' ')}
          data-testid={`opponent-${p.name}`}
        >
          <span aria-hidden>{p.isBot ? '🤖' : '🙂'}</span>
          <span className="font-semibold">{p.name}</span>
          <span className="rounded bg-amber-100 px-1.5 font-black text-stone-900 tabular-nums" title="Tiles left on rack"
            aria-label={`${p.rackCount} tiles left`} data-testid="opponent-rack">
            {p.rackCount}
          </span>
          <span className="text-xs text-stone-400 tabular-nums" aria-label={`${p.gridCount} tiles placed`}>▦ {p.gridCount}</span>
          {!p.connected && <span className="text-xs text-rose-300">reconnecting…</span>}
        </div>
      ))}
    </div>
  )
}
