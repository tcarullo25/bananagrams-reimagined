import { useEffect } from 'react'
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
        <div
          key={toast.id}
          role="status"
          className={[
            'rounded-xl px-4 py-2.5 font-semibold shadow-xl',
            toast.tone === 'error' ? 'bg-rose-600 text-white' : 'bg-stone-100 text-stone-900',
          ].join(' ')}
        >
          {toast.tone === 'error' ? '⚠ ' : ''}{toast.text}
        </div>
      )}
    </div>
  )
}
