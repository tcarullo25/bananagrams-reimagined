import { ConnectionBanner } from './ConnectionBanner'
import { Toast } from './Toast'
import { TableSurface } from '../design'
import type { GameRoom } from '../hooks/useGameRoom'

/**
 * The layout every menu-style screen shares: the felt table, a centered column, safe padding.
 * `align="top"` starts the column at the top (long pages like the lobby and leaderboard).
 */
export function Page({ align = 'center', className, children, ...rest }: React.HTMLAttributes<HTMLElement> & {
  align?: 'center' | 'top'
}) {
  // justify-center first: TV browsers without `safe center` (Chrome < 115) keep it.
  const layout = align === 'center' ? 'justify-center justify-center-safe' : ''
  return (
    <TableSurface className={['min-h-dvh flex flex-col items-center p-6', layout, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </TableSurface>
  )
}

/** Big tile-colored text input with a label above it (names, room codes). */
export function TextField({ label, hint, inputClassName, ...input }: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: React.ReactNode
  inputClassName?: string
}) {
  return (
    <label className="grid gap-1.5">
      <span className="font-semibold">{label}</span>
      <input
        {...input}
        className={inputClassName ?? 'w-full min-w-0 rounded-xl bg-tile px-4 py-3 text-lg font-semibold text-ink outline-none ring-action focus:ring-4'}
      />
      {hint}
    </label>
  )
}

/** The connection banner and toast slip every screen with a room connection shows. */
export function RoomOverlays({ room, toastOnTable }: { room: Pick<GameRoom, 'status' | 'toast' | 'clearToast'>; toastOnTable?: boolean }) {
  return (
    <>
      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} onTable={toastOnTable} />
    </>
  )
}
