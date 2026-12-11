import { useCallback, useState } from 'react'
import { lastPlaced, type BoardAction } from '../lib/board'
import type { PlacedTileDto } from '../lib/contracts'

/**
 * Undo for the last tile placed (a mis-tap is easy on a phone). Wraps `act` to log placements for this
 * round; `undo` sends the newest placed tile that is still on the grid back to the rack.
 */
export function useUndo(act: (a: BoardAction) => void, round: number | undefined, grid: readonly PlacedTileDto[]) {
  const [log, setLog] = useState<{ round: number | undefined; ids: number[] }>({ round: undefined, ids: [] })
  const tracked = useCallback((a: BoardAction) => {
    if (a.kind === 'place') setLog((l) => ({ round, ids: [...(l.round === round ? l.ids : []), a.tileId] }))
    act(a)
  }, [act, round])
  const target = lastPlaced(log.round === round ? log.ids : [], grid)
  /** Returns the square the tile left (or null when there was nothing to undo). */
  const undo = useCallback((): { x: number; y: number } | null => {
    const tile = target === null ? undefined : grid.find((t) => t.id === target)
    if (!tile) return null
    act({ kind: 'return', tileId: tile.id })
    return { x: tile.x, y: tile.y }
  }, [act, target, grid])
  return { act: tracked, canUndo: target !== null, undo }
}
