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
  /** Co-op swaps 1 tile for 1 (needs only 1 in the pool). */
  swapOneForOne?: boolean
  onSwapTap: () => void
  onPrimary: () => void
  /** Why the primary token is waiting, under its label (Theme Race: "2 more Holidays words"). */
  primarySub?: string
}

/** SWAP doubles as a drop zone; the primary token pops once when it becomes available. */
export function ActionBar({ poolCount, primary, ready, checking, dragging, overSwap, swapOneForOne, onSwapTap, onPrimary, primarySub }: Props) {
  const swapMin = swapOneForOne ? 1 : 3
  return (
    <div className="mx-auto flex w-full max-w-2xl gap-3 px-3.5 pt-1.5 pb-3">
      <ActionToken
        variant="swap"
        data-drop="swap"
        onClick={onSwapTap}
        state={poolCount < swapMin ? 'disabled' : 'quiet'}
        drop={overSwap ? 'over' : dragging ? 'armed' : null}
        sub={poolCount < swapMin ? (swapOneForOne ? 'Pool empty' : 'Pool under 3') : overSwap ? 'Drop to swap' : swapOneForOne ? '1 for 1' : '1 for 3'}
        className="flex-1"
      />
      <ActionToken
        variant={primary === 'DRAW!' ? 'draw' : 'done'}
        aria-label={primary}
        onClick={onPrimary}
        state={checking ? 'busy' : ready ? 'available' : 'disabled'}
        sub={primarySub}
        className="flex-[1.4]"
      />
    </div>
  )
}
