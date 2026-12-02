import { useEffect } from 'react'

export function Dialog(props: { title: string; children?: React.ReactNode; actions: React.ReactNode; onCancel?: () => void }) {
  const { onCancel } = props
  useEffect(() => {
    if (!onCancel) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal aria-label={props.title}>
      <div className="w-full max-w-sm rounded-2xl bg-stone-800 p-5 shadow-2xl">
        <h2 className="text-lg font-bold">{props.title}</h2>
        {props.children && <div className="mt-2 text-stone-300">{props.children}</div>}
        <div className="mt-5 flex justify-end gap-2">{props.actions}</div>
      </div>
    </div>
  )
}

export function DialogButton(props: { onClick: () => void; primary?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      autoFocus={props.primary}
      onClick={props.onClick}
      className={[
        'rounded-lg px-4 py-2 font-bold',
        props.primary ? 'bg-amber-400 text-stone-950 active:bg-amber-300' : 'bg-stone-700 text-stone-100 active:bg-stone-600',
      ].join(' ')}
    >
      {props.children}
    </button>
  )
}
