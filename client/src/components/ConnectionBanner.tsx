import { Toast } from '../design'
import type { ConnectionStatus } from '../hooks/useGameRoom'

/** A pinned error slip at the bottom while the connection is down. */
export function ConnectionBanner({ status }: { status: ConnectionStatus }) {
  if (status === 'connected' || status === 'connecting' || status === 'idle') return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <Toast tone="error">{status === 'reconnecting' ? 'Reconnecting…' : 'Disconnected from the game server. Refresh to retry.'}</Toast>
    </div>
  )
}
