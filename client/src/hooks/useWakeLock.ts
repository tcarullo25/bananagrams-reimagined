import { useEffect } from 'react'

/**
 * Keeps the screen on while `active` (a round in progress): phones otherwise dim and lock while you think.
 * The browser drops the lock when the tab is hidden, so it is asked for again when the tab comes back.
 * Where the Wake Lock API is missing or refused, nothing happens.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let gone = false
    const request = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((l) => {
        if (gone) void l.release()
        else lock = l
      }, () => {})
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}
