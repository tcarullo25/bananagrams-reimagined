import { forwardRef, useEffect, useRef } from 'react'
import { playPop } from '../motion'
import { player } from '../tokens'
import { Icon } from './Icon'
import { PlayerMarker } from './PlayerMarker'

export type PanelStatus = 'playing' | 'frozen' | 'winner' | 'left'

export interface PlayerPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  seat: number
  name: string
  /** Tiles left on the rack. */
  tilesLeft?: number
  vip?: boolean
  status?: PanelStatus
  /** Text for the status overlay, e.g. "Frozen 0:08". */
  statusText?: string
  /** Briefly enlarged (whoever just drew). Pops once when it turns on. */
  spotlight?: boolean
}

/**
 * A TV panel: the player's own patch of table in their color, with a stitched edge.
 * `children` is the live grid (canvas or TileGrid), centered in the body.
 * All text is ≥ 32px for reading from 3 meters.
 */
export const PlayerPanel = forwardRef<HTMLDivElement, PlayerPanelProps>(function PlayerPanel(
  { seat, name, tilesLeft, vip, status = 'playing', statusText, spotlight, className, style, children, ...rest }, ref,
) {
  const local = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (spotlight && local.current) playPop(local.current, 0.04)
  }, [spotlight])
  const p = player(seat)
  return (
    <div
      ref={(el) => {
        local.current = el
        if (typeof ref === 'function') ref(el)
        else if (ref) ref.current = el
      }}
      className={['tp-panel', className].filter(Boolean).join(' ')}
      data-status={status}
      data-spotlight={spotlight ? '' : undefined}
      style={{ '--pc': p.hex, ...style } as React.CSSProperties}
      {...rest}
    >
      <div className="tp-panel__head">
        <PlayerMarker seat={seat} size={34} tone="onColor" />
        <span className="tp-panel__name">{name}</span>
        {vip && <span className="tp-panel__vip">VIP</span>}
        {status === 'winner' && <span className="tp-panel__vip" style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><Icon name="crown" size={30} strokeWidth={2.5} />Winner</span>}
        {tilesLeft != null && status !== 'winner' && (
          <span className="tp-panel__count">
            <Icon name="tiles" />
            {tilesLeft} left
          </span>
        )}
      </div>
      <div className="tp-panel__body">
        {children}
        {status === 'frozen' && (
          <div className="tp-panel__status" role="status">
            <span><Icon name="snowflake" size={40} />{statusText ?? 'Frozen'}</span>
          </div>
        )}
        {status === 'left' && (
          <div className="tp-panel__status" role="status" style={{ background: 'rgb(0 0 0 / 0.45)' }}>
            {statusText ?? 'Left the game'}
          </div>
        )}
      </div>
    </div>
  )
})
