export function ConnectionBanner({ status }: { status: string }) {
  if (status === 'connected' || status === 'connecting') return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 bg-rose-700 py-2 text-center text-sm font-semibold text-white" role="status">
      {status === 'reconnecting' ? 'Reconnecting…' : 'Disconnected from the game server. Refresh to retry.'}
    </div>
  )
}
