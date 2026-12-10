import { useEffect } from 'react'
import { Toast as Slip } from '../design'
import type { Toast as ToastData } from '../hooks/useGameRoom'

/**
 * The toast slip. By default it drops near the top of the screen; `onTable` pins it to the top of the
 * nearest positioned parent instead (the game screen's grid), so it never covers the top bar or opponents.
 */
export function Toast({ toast, onClear, onTable = false }: { toast: ToastData | null; onClear: () => void; onTable?: boolean }) {
  useEffect(() => {
    if (!toast) return
    // Errors stay longer: they usually say what to fix.
    const id = setTimeout(onClear, toast.tone === 'error' ? 4500 : 2800)
    return () => clearTimeout(id)
  }, [toast, onClear])

  return (
    <div aria-live="assertive" className={`pointer-events-none ${onTable ? 'absolute top-3' : 'fixed top-16'} inset-x-0 z-[60] flex justify-center px-4`}>
      {toast && (
        <Slip key={toast.id} id={toast.id} tone={toast.tone === 'error' ? 'error' : 'info'}>{toast.text}</Slip>
      )}
    </div>
  )
}
