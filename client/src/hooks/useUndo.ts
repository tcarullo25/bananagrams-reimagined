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
  const undo = useCallback(() => {
    if (target !== null) act({ kind: 'return', tileId: target })
  }, [act, target])
  return { act: tracked, canUndo: target !== null, undo }
}
