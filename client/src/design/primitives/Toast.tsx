import { useLayoutEffect, useRef } from 'react'
import { playSlip } from '../motion'
import { Icon, type IconName } from './Icon'

export type ToastTone = 'info' | 'success' | 'error'

const glyph: Record<ToastTone, IconName> = { info: 'info', success: 'check', error: 'alert' }
const toneName: Record<ToastTone, string> = { info: 'Note', success: 'Nice', error: 'Problem' }

/**
 * A paper slip dropped on the table. Each tone has its own glyph (never color alone).
 * Change `id` to replay the arrival for a new message. Positioning and timing are the caller's.
 */
export function Toast({ tone = 'info', size = 'phone', id, children }: {
  tone?: ToastTone
  size?: 'phone' | 'tv'
  id?: string | number
  children: React.ReactNode
}) {
  const el = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (el.current && id !== undefined) playSlip(el.current, size === 'tv' ? -40 : -24)
  }, [id, size])
  return (
    <div ref={el} className="tp-toast" data-tone={tone} data-size={size} role="status">
      <span className="tp-toast__glyph">
        <Icon name={glyph[tone]} strokeWidth={3} title={toneName[tone]} />
      </span>
      <span>{children}</span>
    </div>
  )
}
