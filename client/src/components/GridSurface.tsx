import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { DotGrid, TableSurface, Tile } from '../design'
import type { PlacedTileDto } from '../lib/contracts'
import { ZoomControls } from './ZoomControls'

export const CELL = 48
const MIN_SCALE = 0.4
const MAX_SCALE = 2.5
const TAP_SLOP = 6

interface View { x: number; y: number; scale: number }

export interface GridSurfaceHandle {
  /** The grid cell under a screen point, or null if the point is outside the surface. */
  cellAt(clientX: number, clientY: number): { x: number; y: number } | null
  recenter(): void
  /** Pans just enough to keep a cell on screen (keyboard cursor). */
  ensureVisible(cell: { x: number; y: number }): void
}

interface Props {
  tiles: PlacedTileDto[]
  /** Selected grid tiles (one, or a whole word after a long press). */
  selectedIds: number[]
  draggingId: number | null
  hasSelection: boolean
  /** Changing this re-fits the view (e.g. a new round). */
  fitKey: unknown
  /** Keyboard cursor, drawn as an outlined cell with a direction arrow. */
  cursor?: { x: number; y: number; dir: 'across' | 'down' } | null
  /** The tile whose move was just refused; a new `n` replays its shake. */
  shake?: { tileId: number; n: number } | null
  /** Teams: a teammate's "look here" cell, pulsing for a few seconds. */
  marker?: { x: number; y: number; from: string; n: number } | null
  /** Assist: "x,y" keys of tiles in invalid words (dashed brick underline). */
  invalidCells?: Set<string> | null
  /** Theme Race: "x,y" keys of tiles in theme words (double marigold bar). Invalid wins where both apply. */
  themeCells?: Set<string> | null
  onCellTap: (cell: { x: number; y: number }) => void
  onTilePointerDown: (e: React.PointerEvent, tile: PlacedTileDto) => void
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function fitView(tiles: PlacedTileDto[], width: number, height: number): View {
  if (tiles.length === 0) return { x: width / 2 - CELL / 2, y: height / 2 - CELL / 2, scale: 1 }
  const xs = tiles.map((t) => t.x)
  const ys = tiles.map((t) => t.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const pad = CELL * 1.5
  const w = (maxX - minX + 1) * CELL
  const h = (maxY - minY + 1) * CELL
  const scale = clamp(Math.min((width - pad * 2) / w, (height - pad * 2) / h), MIN_SCALE, 1.25)
  const cx = ((minX + maxX + 1) / 2) * CELL
  const cy = ((minY + maxY + 1) / 2) * CELL
  return { scale, x: width / 2 - cx * scale, y: height / 2 - cy * scale }
}

type Gesture =
  | { kind: 'pan'; startX: number; startY: number; view: View; moved: boolean }
  | { kind: 'pinch'; dist: number; midX: number; midY: number; view: View }

/**
 * Pannable, zoomable grid (DESIGN.md §7.2): one-finger pan on empty space, pinch, wheel or the zoom
 * buttons to zoom, double-tap empty space (or the fit button) to recenter. Tiles are DOM elements in a transformed layer.
 */
export const GridSurface = memo(forwardRef<GridSurfaceHandle, Props>(function GridSurface(
  { tiles, selectedIds, draggingId, hasSelection, fitKey, cursor, shake, marker, invalidCells, themeCells, onCellTap, onTilePointerDown }, ref,
) {
  // Tiles already on the grid at first render (a reconnect) shouldn't all bounce in.
  const settled = useRef(false)
  useEffect(() => { settled.current = true }, [])
  const surface = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const viewRef = useRef(view)
  viewRef.current = view
  const tilesRef = useRef(tiles)
  tilesRef.current = tiles

  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<Gesture | null>(null)
  const pinched = useRef(false)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)

  const recenter = useCallback(() => {
    const el = surface.current
    if (el) setView(fitView(tilesRef.current, el.clientWidth, el.clientHeight))
  }, [])

  useLayoutEffect(recenter, [fitKey, recenter])

  useImperativeHandle(ref, () => ({
    cellAt(clientX, clientY) {
      const el = surface.current
      if (!el) return null
      const r = el.getBoundingClientRect()
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null
      const v = viewRef.current
      return {
        x: Math.floor((clientX - r.left - v.x) / (CELL * v.scale)),
        y: Math.floor((clientY - r.top - v.y) / (CELL * v.scale)),
      }
    },
    recenter,
    ensureVisible(cell) {
      const el = surface.current
      if (!el) return
      const v = viewRef.current
      const size = CELL * v.scale
      const margin = size
      const left = v.x + cell.x * size, top = v.y + cell.y * size
      let dx = 0, dy = 0
      if (left < margin) dx = margin - left
      else if (left + size > el.clientWidth - margin) dx = el.clientWidth - margin - (left + size)
      if (top < margin) dy = margin - top
      else if (top + size > el.clientHeight - margin) dy = el.clientHeight - margin - (top + size)
      if (dx || dy) setView({ ...v, x: v.x + dx, y: v.y + dy })
    },
  }), [recenter])

  // Zoom keeping the world point under (clientX, clientY) fixed.
  const zoomAt = useCallback((clientX: number, clientY: number, from: View, scale: number): View => {
    const r = surface.current!.getBoundingClientRect()
    const s = clamp(scale, MIN_SCALE, MAX_SCALE)
    const wx = (clientX - r.left - from.x) / from.scale
    const wy = (clientY - r.top - from.y) / from.scale
    return { scale: s, x: clientX - r.left - wx * s, y: clientY - r.top - wy * s }
  }, [])

  // Zoom buttons: zoom around the middle of the surface.
  const zoomBy = useCallback((factor: number) => {
    const r = surface.current?.getBoundingClientRect()
    if (!r) return
    const v = viewRef.current
    setView(zoomAt(r.left + r.width / 2, r.top + r.height / 2, v, v.scale * factor))
  }, [zoomAt])

  useEffect(() => {
    const el = surface.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const v = viewRef.current
      setView(zoomAt(e.clientX, e.clientY, v, v.scale * Math.exp(-e.deltaY * 0.0015)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const startPinch = () => {
    const [a, b] = [...pointers.current.values()]
    gesture.current = {
      kind: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2, view: viewRef.current,
    }
    pinched.current = true
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) {
      pinched.current = false
      gesture.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, view: viewRef.current, moved: false }
    } else if (pointers.current.size === 2) {
      startPinch()
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2
      const zoomed = zoomAt(g.midX, g.midY, g.view, g.view.scale * (dist / g.dist))
      setView({ ...zoomed, x: zoomed.x + (midX - g.midX), y: zoomed.y + (midY - g.midY) })
    } else if (g.kind === 'pan') {
      const dx = e.clientX - g.startX, dy = e.clientY - g.startY
      if (!g.moved && Math.hypot(dx, dy) > TAP_SLOP) g.moved = true
      if (g.moved) setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy })
    }
  }

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)
    const g = gesture.current
    if (pointers.current.size === 1) {
      // Pinch → pan with the remaining finger, never a tap.
      const [p] = [...pointers.current.values()]
      gesture.current = { kind: 'pan', startX: p.x, startY: p.y, view: viewRef.current, moved: true }
      return
    }
    if (pointers.current.size > 0) return
    gesture.current = null
    if (e.type === 'pointercancel' || g?.kind !== 'pan' || g.moved || pinched.current) return

    const now = performance.now()
    const prev = lastTap.current
    if (!hasSelection && e.pointerType !== 'mouse' && prev && now - prev.t < 320 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 30) {
      lastTap.current = null
      recenter()
      return
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY }
    const r = surface.current!.getBoundingClientRect()
    const v = viewRef.current
    onCellTap({
      x: Math.floor((e.clientX - r.left - v.x) / (CELL * v.scale)),
      y: Math.floor((e.clientY - r.top - v.y) / (CELL * v.scale)),
    })
  }

  return (
    <TableSurface
      ref={surface}
      data-drop="grid"
      data-testid="grid"
      className="relative flex-1 min-h-0 overflow-hidden touch-none"
      style={{ cursor: hasSelection ? 'crosshair' : 'grab' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
      >
        <DotGrid near={tiles} />
        {marker && (
          <div key={marker.n} data-testid="look-here" data-cell={`${marker.x},${marker.y}`} aria-label={`${marker.from} says look here`}
            className="pointer-events-none absolute z-20 animate-ping rounded-full border-4 border-action motion-reduce:animate-none"
            style={{ left: marker.x * CELL - 6, top: marker.y * CELL - 6, width: CELL + 12, height: CELL + 12, animationIterationCount: 4 }} />
        )}
        {cursor && (
          <div
            data-testid="cursor"
            data-cell={`${cursor.x},${cursor.y}`}
            data-dir={cursor.dir}
            aria-hidden
            className="pointer-events-none absolute z-10 rounded-lg border-[3px] border-action shadow-[0_0_14px_rgba(255,182,39,0.65)]"
            style={{ left: cursor.x * CELL, top: cursor.y * CELL, width: CELL, height: CELL }}
          >
            <span className="absolute text-sm font-black leading-none text-action"
              style={cursor.dir === 'across' ? { right: -12, top: CELL / 2 - 8 } : { bottom: -14, left: CELL / 2 - 6 }}>
              {/* \uFE0E = show as text: phones otherwise swap ▶ for the ▶️ emoji (▼ has none), so the two never matched. */}
              {cursor.dir === 'across' ? '▶\uFE0E' : '▼\uFE0E'}
            </span>
          </div>
        )}
        {tiles.map((t) => (
          <div
            key={t.id}
            data-tile={t.id}
            data-letter={t.letter}
            data-cell={`${t.x},${t.y}`}
            className="absolute touch-none"
            style={{ left: t.x * CELL + 2, top: t.y * CELL + 2 }}
            onPointerDown={(e) => onTilePointerDown(e, t)}
            role="button"
            aria-label={`${t.letter} at ${t.x}, ${t.y}`}
          >
            <Tile
              letter={t.letter}
              size={CELL - 4}
              state={selectedIds.includes(t.id) ? 'selected' : 'resting'}
              imprint={t.id === draggingId}
              settleKey={`${t.x},${t.y}`}
              settleOnMount={settled.current}
              shakeKey={shake?.tileId === t.id ? shake.n : undefined}
              word={invalidCells?.has(`${t.x},${t.y}`) ? 'invalid' : themeCells?.has(`${t.x},${t.y}`) ? 'theme' : null}
            />
          </div>
        ))}
      </div>
      <ZoomControls onZoom={zoomBy} onFit={recenter} />
    </TableSurface>
  )
}))
