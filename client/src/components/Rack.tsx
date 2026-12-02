import type { TileDto } from '../lib/contracts'
import { TileFace } from './TileFace'

interface Props {
  tiles: TileDto[]
  selectedId: number | null
  draggingId: number | null
  canReturnAll: boolean
  onTilePointerDown: (e: React.PointerEvent, tile: TileDto) => void
  onRackTap: () => void
  onShuffle: () => void
  onAlphabetize: () => void
  onReturnAll: () => void
  /** Shows the keyboard-shortcuts button (devices with a keyboard). */
  onShowKeys?: () => void
  /** Shown when the rack is empty, e.g. "Press DRAW!". */
  emptyHint?: string
}

/**
 * The player's rack. Tiles wrap onto extra rows instead of scrolling sideways: on touch screens a
 * sideways scroll fights with dragging tiles (decision logged in CLAUDE.md).
 */
export function Rack(p: Props) {
  return (
    <div
      data-drop="rack"
      data-testid="rack"
      className="bg-stone-950/90 border-t border-stone-700 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('[data-tile],button')) p.onRackTap()
      }}
    >
      <div className="flex items-center gap-2 mb-2 text-sm">
        <div className="mr-auto flex items-baseline gap-2" aria-live="polite" data-testid="rack-count">
          {p.tiles.length === 0 ? (
            <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-base font-black text-emerald-300">
              ✓ All placed{p.emptyHint ? <span className="font-semibold text-emerald-200"> · {p.emptyHint}</span> : null}
            </span>
          ) : (
            <>
              <span className="min-w-10 rounded-lg bg-amber-400 px-2 py-0.5 text-center text-2xl font-black tabular-nums text-stone-950">
                {p.tiles.length}
              </span>
              <span className="whitespace-nowrap text-base font-bold text-stone-100">{p.tiles.length === 1 ? 'tile' : 'tiles'} left</span>
            </>
          )}
        </div>
        {p.onShowKeys && <RackButton onClick={p.onShowKeys} label="Keyboard shortcuts">⌨ Keys</RackButton>}
        <RackButton onClick={p.onShuffle} label="Shuffle rack">⤮ Shuffle</RackButton>
        <RackButton onClick={p.onAlphabetize} label="Sort rack A to Z">A→Z</RackButton>
        <RackButton onClick={p.onReturnAll} label="Return all tiles to rack" disabled={!p.canReturnAll}>↩ All</RackButton>
      </div>
      <div className="flex flex-wrap gap-1.5 min-h-12 justify-center">
        {p.tiles.map((t) => (
          <div
            key={t.id}
            data-tile={t.id}
            data-letter={t.letter}
            role="button"
            aria-label={`Rack tile ${t.letter}`}
            aria-pressed={t.id === p.selectedId}
            className="touch-none cursor-grab"
            onPointerDown={(e) => p.onTilePointerDown(e, t)}
          >
            <TileFace letter={t.letter} size={44} selected={t.id === p.selectedId} dimmed={t.id === p.draggingId} />
          </div>
        ))}
      </div>
    </div>
  )
}

function RackButton(props: { onClick: () => void; label: string; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      className="whitespace-nowrap rounded-md bg-stone-800 px-2.5 py-1.5 font-semibold text-stone-200 active:bg-stone-700 disabled:opacity-40"
    >
      {props.children}
    </button>
  )
}
