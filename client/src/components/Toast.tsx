import { useEffect } from 'react'
import { Toast as Slip } from '../design'
import type { Toast as ToastData } from '../hooks/useGameRoom'

export function Toast({ toast, onClear }: { toast: ToastData | null; onClear: () => void }) {
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(onClear, 2800)
    return () => clearTimeout(id)
  }, [toast, onClear])

  return (
    <div aria-live="assertive" className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex justify-center px-4">
      {toast && (
        <Slip key={toast.id} id={toast.id} tone={toast.tone === 'error' ? 'error' : 'info'}>{toast.text}</Slip>
      )}
    </div>
  )
}
