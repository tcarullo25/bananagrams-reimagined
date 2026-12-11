import { useRef } from 'react'
import { Rack as Tray, Tile, TrayButton } from '../design'
import type { TileDto } from '../lib/contracts'
import { rackTileSize } from '../lib/layout'

interface Props {
  tiles: TileDto[]
  selectedId: number | null
  draggingId: number | null
  canReturnAll: boolean
  /** The tile whose move was just refused; a new `n` replays its shake. */
  shake?: { tileId: number; n: number } | null
  onTilePointerDown: (e: React.PointerEvent, tile: TileDto) => void
  onRackTap: () => void
  onShuffle: () => void
  onAlphabetize: () => void
  onReturnAll: () => void
  /** Take back the last tile placed. */
  onUndo: () => void
  canUndo: boolean
  /** Shows the keyboard-shortcuts button (devices with a keyboard). */
  onShowKeys?: () => void
  /** A placed tile (or word) is held: the rack lights up and says it takes it back. */
  takeBack?: { by: 'tap' | 'drag' } | null
  /** Shown when the rack is empty, e.g. "press DRAW!". */
  emptyHint?: string
}

/**
 * The player's rack: the kit's walnut tray. Tiles wrap onto extra rows instead of scrolling sideways
 * (decision 18). The count is a big marigold badge so it's easy to see how many are left (user request).
 */
export function Rack(p: Props) {
  const n = p.tiles.length
  const size = rackTileSize(typeof window === 'undefined' ? 0 : window.innerWidth)
  // A tap on the rack's empty space must also start there: a tapped tile that leaves the rack (typed in)
  // can leave a gap under the finger, and the browser then sends the click to the tray.
  const downOnSpace = useRef(false)
  const onSpace = (target: EventTarget) => !(target as HTMLElement).closest('[data-tile],button')
  return (
    <Tray
      data-drop="rack"
      data-testid="rack"
      data-armed={p.takeBack ? '' : undefined}
      onPointerDownCapture={(e) => { downOnSpace.current = onSpace(e.target) }}
      onClick={(e) => {
        if (downOnSpace.current && onSpace(e.target)) p.onRackTap()
      }}
      empty={null}
      count={
        <span className="flex items-baseline gap-2" data-testid="rack-count">
          {p.takeBack ? (
            <span className="whitespace-nowrap font-bold text-action" data-testid="rack-take-back">
              {p.takeBack.by === 'drag' ? 'Drop' : 'Tap'} here to put back
            </span>
          ) : n === 0 ? (
            <span className="font-bold text-action">✓ All placed{p.emptyHint ? <span className="font-semibold"> · {p.emptyHint}</span> : null}</span>
          ) : (
            <>
              <span className="min-w-10 rounded-lg bg-action px-2 py-0.5 text-center text-2xl font-black tabular-nums text-ink">{n}</span>
              <span className="whitespace-nowrap text-base font-bold">{n === 1 ? 'tile' : 'tiles'} left</span>
            </>
          )}
        </span>
      }
      tools={<>
        {p.onShowKeys && <TrayButton aria-label="Keyboard shortcuts" onClick={p.onShowKeys}>Keys</TrayButton>}
        {/* Nothing to order in an empty rack: hiding these leaves the "All placed" hint room for one line. */}
        {n > 0 && <TrayButton icon="shuffle" aria-label="Shuffle rack" onClick={p.onShuffle} />}
        {n > 0 && <TrayButton icon="sort" aria-label="Sort rack A to Z" onClick={p.onAlphabetize} />}
        <TrayButton icon="undo" aria-label="Undo last tile" title="Undo last tile" disabled={!p.canUndo} onClick={p.onUndo} />
        <TrayButton icon="returnAll" aria-label="Return all tiles to rack" disabled={!p.canReturnAll} onClick={p.onReturnAll}>All</TrayButton>
      </>}
    >
      {p.tiles.map((t) => (
        <Tile
          key={t.id}
          letter={t.letter}
          size={size}
          state={t.id === p.selectedId ? 'selected' : 'resting'}
          imprint={t.id === p.draggingId}
          shakeKey={p.shake?.tileId === t.id ? p.shake.n : undefined}
          data-tile={t.id}
          data-letter={t.letter}
          role="button"
          aria-label={`Rack tile ${t.letter}`}
          aria-pressed={t.id === p.selectedId}
          className="touch-none cursor-grab"
          onPointerDown={(e) => p.onTilePointerDown(e, t)}
        />
      ))}
    </Tray>
  )
}
