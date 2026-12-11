import { ActionToken } from '../design'

interface Props {
  poolCount: number
  /** DRAW! while the pool can give everyone a tile, otherwise DONE! (DESIGN.md §3.4). */
  primary: 'DRAW!' | 'DONE!'
  ready: boolean
  checking: boolean
  /** A tile SWAP can take is held (tapped or dragged): SWAP lights up and says how. */
  swapHeld?: { letter: string; by: 'tap' | 'drag' } | null
  /** The dragged tile is over SWAP right now. */
  overSwap?: boolean
  /** Co-op swaps 1 tile for 1 (needs only 1 in the pool). */
  swapOneForOne?: boolean
  onSwapTap: () => void
  onPrimary: () => void
  /** The greyed-out primary token was tapped: say what it's waiting for. */
  onPrimaryBlocked?: () => void
  /** Why the primary token is waiting, under its label (Theme Race: "2 more Holidays words"). */
  primarySub?: string
}

/**
 * SWAP doubles as a drop zone and lights up while a tile it can take is held; the primary token pops once
 * when it becomes available.
 */
export function ActionBar({ poolCount, primary, ready, checking, swapHeld, overSwap, swapOneForOne, onSwapTap, onPrimary, onPrimaryBlocked, primarySub }: Props) {
  const swapMin = swapOneForOne ? 1 : 3
  return (
    <div className="mx-auto flex w-full max-w-2xl gap-3 px-3.5 pt-1.5 pb-3">
      <ActionToken
        variant="swap"
        data-drop="swap"
        onClick={onSwapTap}
        state={poolCount < swapMin ? 'disabled' : 'quiet'}
        drop={overSwap ? 'over' : swapHeld ? 'armed' : null}
        sub={poolCount < swapMin ? (swapOneForOne ? 'Pool empty' : 'Pool under 3')
          : overSwap ? 'Drop to swap'
          : swapHeld?.by === 'drag' ? 'Drop here to swap'
          : swapHeld ? `Tap to swap ${swapHeld.letter}`
          : swapOneForOne ? '1 for 1' : '1 for 3'}
        className="flex-1"
      />
      <ActionToken
        variant={primary === 'DRAW!' ? 'draw' : 'done'}
        aria-label={primary}
        // Greyed out but still tappable (aria-disabled), so a tap can explain what it's waiting for.
        onClick={ready ? onPrimary : onPrimaryBlocked}
        disabled={checking}
        aria-disabled={!ready && !checking ? true : undefined}
        state={checking ? 'busy' : ready ? 'available' : 'disabled'}
        sub={primarySub}
        className="flex-[1.4]"
      />
    </div>
  )
}
