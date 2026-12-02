import { ActionToken } from '../design'

interface Props {
  poolCount: number
  /** DRAW! while the pool can give everyone a tile, otherwise DONE! (DESIGN.md §3.4). */
  primary: 'DRAW!' | 'DONE!'
  ready: boolean
  checking: boolean
  /** A tile is being dragged (SWAP shows it can take it), and whether it's over SWAP right now. */
  dragging?: boolean
  overSwap?: boolean
  onSwapTap: () => void
  onPrimary: () => void
}

/** SWAP doubles as a drop zone; the primary token pops once when it becomes available. */
export function ActionBar({ poolCount, primary, ready, checking, dragging, overSwap, onSwapTap, onPrimary }: Props) {
  return (
    <div className="flex gap-3 px-3.5 pt-1.5 pb-3">
      <ActionToken
        variant="swap"
        data-drop="swap"
        onClick={onSwapTap}
        state={poolCount < 3 ? 'disabled' : 'quiet'}
        drop={overSwap ? 'over' : dragging ? 'armed' : null}
        sub={poolCount < 3 ? 'Pool under 3' : overSwap ? 'Drop to swap' : '1 for 3'}
        className="flex-1"
      />
      <ActionToken
        variant={primary === 'DRAW!' ? 'draw' : 'done'}
        aria-label={primary}
        onClick={onPrimary}
        state={checking ? 'busy' : ready ? 'available' : 'disabled'}
        className="flex-[1.4]"
      />
    </div>
  )
}
