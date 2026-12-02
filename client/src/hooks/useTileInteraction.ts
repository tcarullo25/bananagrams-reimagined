import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Board, BoardAction } from '../lib/board'
import type { GridSurfaceHandle } from '../components/GridSurface'

export type TileSource = 'rack' | 'grid'
export interface Selection { tileId: number; from: TileSource }
/** Set when a drag starts (x, y = where it started); later positions go to `onDragMove`, not state. */
export interface DragState { tileId: number; letter: string; from: TileSource; x: number; y: number }

const DRAG_THRESHOLD = 8

/**
 * Tap-to-place and drag-and-drop for tiles (DESIGN.md §7.2).
 * Tap: select a tile, then tap a cell (place / move) or the rack (return).
 * Drag: rack → cell, cell → cell, cell → rack, or any tile → Swap.
 */
export function useTileInteraction(opts: {
  grid: RefObject<GridSurfaceHandle | null>
  board: Board
  act: (a: BoardAction) => void
  requestSwap: (tileId: number) => void
  enabled: boolean
  /** Called on every pointer move during a drag (move the ghost here; no re-render). */
  onDragMove?: (x: number, y: number) => void
}) {
  const [selection, setSelection] = useState<Selection | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  /** The dragged tile is over the SWAP token (drop feedback). */
  const [overSwap, setOverSwap] = useState(false)
  const latest = useRef(opts)
  latest.current = opts
  const selectionRef = useRef(selection)
  selectionRef.current = selection

  // Drop a selection whose tile went away (swapped, round ended, rolled back).
  useEffect(() => {
    if (!selection) return
    const { rack, grid } = opts.board
    const stillThere = selection.from === 'rack'
      ? rack.some((t) => t.id === selection.tileId)
      : grid.some((t) => t.id === selection.tileId)
    if (!stillThere) setSelection(null)
  }, [opts.board, selection])

  const moveTo = useCallback((tileId: number, from: TileSource, cell: { x: number; y: number }) => {
    const { act } = latest.current
    act(from === 'rack' ? { kind: 'place', tileId, ...cell } : { kind: 'move', tileId, ...cell })
  }, [])

  const dropAt = useCallback((clientX: number, clientY: number, tileId: number, from: TileSource) => {
    const target = (document.elementFromPoint(clientX, clientY)?.closest('[data-drop]') as HTMLElement | null)?.dataset.drop
    const { grid, act, requestSwap } = latest.current
    if (target === 'grid') {
      const cell = grid.current?.cellAt(clientX, clientY)
      if (cell) moveTo(tileId, from, cell)
    } else if (target === 'rack' && from === 'grid') {
      act({ kind: 'return', tileId })
    } else if (target === 'swap') {
      requestSwap(tileId)
    }
  }, [moveTo])

  const tapTile = useCallback((tileId: number, from: TileSource) => {
    setSelection((cur) => (cur?.tileId === tileId ? null : { tileId, from }))
  }, [])

  const onTilePointerDown = useCallback((e: React.PointerEvent, tile: { id: number; letter: string }, from: TileSource) => {
    if (!latest.current.enabled) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    const pointerId = e.pointerId
    const startX = e.clientX, startY = e.clientY
    let dragging = false

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) > DRAG_THRESHOLD) {
        dragging = true
        setSelection(null)
        setDrag({ tileId: tile.id, letter: tile.letter, from, x: ev.clientX, y: ev.clientY })
      }
      if (dragging) {
        latest.current.onDragMove?.(ev.clientX, ev.clientY)
        const over = !!document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-drop="swap"]')
        setOverSwap((prev) => (prev === over ? prev : over))
      }
    }
    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      if (dragging) {
        setDrag(null)
        setOverSwap(false)
        if (ev.type === 'pointerup') dropAt(ev.clientX, ev.clientY, tile.id, from)
      } else if (ev.type === 'pointerup') {
        tapTile(tile.id, from)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }, [dropAt, tapTile])

  const tapCell = useCallback((cell: { x: number; y: number }) => {
    const sel = selectionRef.current
    if (!sel || !latest.current.enabled) return
    moveTo(sel.tileId, sel.from, cell)
    setSelection(null)
  }, [moveTo])

  const tapRack = useCallback(() => {
    const sel = selectionRef.current
    if (sel?.from === 'grid' && latest.current.enabled) latest.current.act({ kind: 'return', tileId: sel.tileId })
    setSelection(null)
  }, [])

  return {
    selection, drag, overSwap, onTilePointerDown, tapCell, tapRack,
    clearSelection: useCallback(() => setSelection(null), []),
  }
}
