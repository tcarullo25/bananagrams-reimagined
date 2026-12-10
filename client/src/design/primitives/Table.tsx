import { forwardRef, memo, useMemo } from 'react'
import { CELL } from '../tokens'
import { Tile, type TileState, type TileWord } from './Tile'

/**
 * The baize play surface: saturated bottle green with felt texture and a soft lamp vignette.
 * `tone="tv"` is a deeper version for the TV backdrop, so player panels stand out on it.
 * Pass-through props (data-*, pointer handlers, ref) go to the root element.
 */
export const TableSurface = forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & { tone?: 'play' | 'tv' }>(
  function TableSurface({ tone = 'play', className, children, ...rest }, ref) {
    return (
      <div ref={ref} className={['tp-table', className].filter(Boolean).join(' ')} data-tone={tone} {...rest}>
        {children}
      </div>
    )
  },
)

export interface GridCell { x: number; y: number }

/**
 * Cell dots that only show near tiles: a faint dot pattern masked to a soft circle around each
 * `near` cell. Place it inside the world (pan/zoom) layer, so panning moves it with no repaint.
 * With no cells, dots show around `fallback` (e.g. the origin, so an empty grid still shows where to start).
 */
export const DotGrid = memo(function DotGrid({ near, cell = CELL, reach = 2.6, fallback = { x: 0, y: 0 } }: {
  near: readonly GridCell[]
  cell?: number
  /** Radius of the visible area around each cell, in cells. */
  reach?: number
  fallback?: GridCell
}) {
  const style = useMemo(() => {
    const cells = near.length > 0 ? near : [fallback]
    const pad = Math.ceil(reach) + 1
    const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y)
    const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad
    const maxX = Math.max(...xs) + pad, maxY = Math.max(...ys) + pad
    const r = reach * cell
    const mask = cells
      .map((c) => `radial-gradient(circle ${r}px at ${(c.x - minX + 0.5) * cell}px ${(c.y - minY + 0.5) * cell}px, #000 35%, transparent)`)
      .join(', ')
    return {
      left: minX * cell,
      top: minY * cell,
      width: (maxX - minX + 1) * cell,
      height: (maxY - minY + 1) * cell,
      backgroundSize: `${cell}px ${cell}px`,
      maskImage: mask,
      WebkitMaskImage: mask,
    } satisfies React.CSSProperties
  }, [near, cell, reach, fallback])
  return <div className="tp-dotgrid" style={style} aria-hidden />
})

export interface GridTile {
  id?: string | number
  x: number
  y: number
  letter: string
  state?: TileState
  word?: TileWord
}

/**
 * A static grid of tiles, auto-fitted into a `width` × `height` box (results, TV panels, previews).
 * `maxCell` caps the cell size so a short word doesn't become enormous.
 */
export const TileGrid = memo(function TileGrid({ tiles, width, height, maxCell = 56, minCell = 12, dots = false, label }: {
  tiles: readonly GridTile[]
  width: number
  height: number
  maxCell?: number
  minCell?: number
  dots?: boolean
  label?: string
}) {
  if (tiles.length === 0) return <div style={{ width, height }} aria-label={label} />
  const xs = tiles.map((t) => t.x), ys = tiles.map((t) => t.y)
  const minX = Math.min(...xs), minY = Math.min(...ys)
  const cols = Math.max(...xs) - minX + 1, rows = Math.max(...ys) - minY + 1
  const cell = Math.max(minCell, Math.min(maxCell, Math.floor(Math.min(width / (cols + 0.4), height / (rows + 0.4)))))
  const gap = Math.max(1, Math.round(cell * 0.05))
  const w = cols * cell, h = rows * cell
  return (
    <div role="img" aria-label={label} style={{ position: 'relative', width: w, height: h, flex: 'none' }}>
      {dots && <DotGrid near={tiles.map((t) => ({ x: t.x - minX, y: t.y - minY }))} cell={cell} reach={1.6} />}
      {tiles.map((t, i) => (
        <Tile
          key={t.id ?? i}
          letter={t.letter}
          size={cell - gap * 2}
          state={t.state}
          word={t.word}
          // Grid art, not a piece to read and grab: the letter scales with the tile instead of keeping
          // the 20 px floor, which would spill past small tiles (DESIGN-SYSTEM.md §10).
          style={{ position: 'absolute', left: (t.x - minX) * cell + gap, top: (t.y - minY) * cell + gap,
            '--fs': `${Math.round((cell - gap * 2) * 0.58)}px` } as React.CSSProperties}
        />
      ))}
    </div>
  )
})
