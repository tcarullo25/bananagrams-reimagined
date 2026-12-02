import { forwardRef } from 'react'
import { Icon, type IconName } from './Icon'

/**
 * The rack: a walnut tray with a routed groove the tiles sit in. Tiles wrap onto extra rows
 * (CLAUDE.md decision 18). `children` are the tiles; `tools` are TrayButtons.
 * Pass-through props (data-drop, onClick, ref) go to the tray root.
 */
export const Rack = forwardRef<HTMLDivElement, Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> & {
  /** Shown left of the tools, e.g. "9 tiles". */
  count?: React.ReactNode
  tools?: React.ReactNode
  /** Shown in the groove when there are no tiles. */
  empty?: React.ReactNode
}>(function Rack({ count, tools, empty = 'Rack empty', className, children, ...rest }, ref) {
  const hasTiles = Array.isArray(children) ? children.length > 0 : !!children
  return (
    <div ref={ref} className={['tp-tray', className].filter(Boolean).join(' ')} {...rest}>
      {(count != null || tools) && (
        <div className="tp-tray__bar">
          <span className="tp-tray__count" aria-live="polite">{count}</span>
          {tools}
        </div>
      )}
      <div className="tp-tray__groove">
        {hasTiles ? children : <span className="tp-tray__empty">{empty}</span>}
      </div>
    </div>
  )
})

/** A small peg button set into the tray. Give it an icon and a short label, or an `aria-label`. */
export function TrayButton({ icon, children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName }) {
  return (
    <button type="button" className={['tp-traybtn', className].filter(Boolean).join(' ')} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}
