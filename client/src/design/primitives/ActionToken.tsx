import { forwardRef, useEffect, useRef } from 'react'
import { playPop } from '../motion'

export type ActionVariant = 'draw' | 'swap' | 'done' | 'go'
/** quiet: there but not urging you. available: go! (DRAW!/DONE! only). disabled: pressed flat. busy: waiting on the server. */
export type ActionState = 'quiet' | 'available' | 'disabled' | 'busy'
/** SWAP drop-zone feedback while a tile is being dragged. */
export type ActionDrop = 'armed' | 'over' | null

const labels: Record<ActionVariant, string> = { draw: 'DRAW!', swap: 'SWAP', done: 'DONE!', go: 'GO!' }

export interface ActionTokenProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant: ActionVariant
  state?: ActionState
  drop?: ActionDrop
  /** Small line under the imprint, e.g. "1 for 3" or "Drop here". */
  sub?: React.ReactNode
  /** Replaces the imprint text (rarely needed). */
  label?: string
}

/**
 * DRAW! / SWAP / DONE! (and GO! on the setup screen) as chunky game tokens. The face presses down onto its own thickness.
 * When `state` turns `available`, or `drop` turns `armed`, the token pops once; it never pulses on its own.
 */
export const ActionToken = forwardRef<HTMLButtonElement, ActionTokenProps>(function ActionToken(
  { variant, state = 'quiet', drop = null, sub, label, className, disabled, ...rest }, ref,
) {
  const face = useRef<HTMLSpanElement>(null)
  const prev = useRef(state)
  useEffect(() => {
    if (state === 'available' && prev.current !== 'available' && face.current) playPop(face.current)
    prev.current = state
  }, [state])
  // A drop zone pops once when it lights up, so the eye finds it.
  const armed = drop !== null
  useEffect(() => {
    if (armed && face.current) playPop(face.current)
  }, [armed])

  const busy = state === 'busy'
  const text = label ?? labels[variant]
  return (
    <button
      ref={ref}
      type="button"
      className={['tp-token', className].filter(Boolean).join(' ')}
      data-variant={variant}
      data-state={state}
      data-zone={drop ?? undefined}
      disabled={disabled ?? state === 'disabled'}
      aria-busy={busy || undefined}
      {...rest}
    >
      <span ref={face} className="tp-token__face">
        <span className="tp-token__label">
          {busy ? 'Checking' : text}
          {busy && <span className="tp-token__dots" aria-hidden><i /><i /><i /></span>}
        </span>
        {sub && <span className="tp-token__sub">{sub}</span>}
      </span>
    </button>
  )
})
