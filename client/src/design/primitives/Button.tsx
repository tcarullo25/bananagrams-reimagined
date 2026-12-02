import { forwardRef } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost'

/**
 * Everything that isn't a game piece: Play again, Cancel, Create room. UI face, sentence case.
 * Primary is an ivory piece with ink text; marigold is reserved for DRAW!/DONE!.
 * For links, put `className="tp-button"` and `data-variant` on the link element.
 */
export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: 'md' | 'lg'
}>(function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={['tp-button', className].filter(Boolean).join(' ')}
      data-variant={variant === 'secondary' ? undefined : variant}
      data-size={size === 'lg' ? 'lg' : undefined}
      {...rest}
    />
  )
})

/**
 * A dialog sheet: a score card laid on the table, over a dimmed scrim. Presentational: focus
 * handling and closing are the caller's (as with the current Dialog).
 */
export function Sheet({ title, children, actions }: { title: string; children?: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div className="tp-scrim" role="dialog" aria-modal aria-label={title}>
      <div className="tp-sheet">
        <h2 className="tp-sheet__title">{title}</h2>
        {children && <div className="tp-sheet__body">{children}</div>}
        <div className="tp-sheet__actions">{actions}</div>
      </div>
    </div>
  )
}
