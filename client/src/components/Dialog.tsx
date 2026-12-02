import { useEffect } from 'react'
import { Button, Sheet } from '../design'

/** The kit's Sheet, plus Esc to cancel. Give the confirming button `primary` so Enter presses it. */
export function Dialog(props: { title: string; children?: React.ReactNode; actions: React.ReactNode; onCancel?: () => void }) {
  const { onCancel } = props
  useEffect(() => {
    if (!onCancel) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])
  return <Sheet title={props.title} actions={props.actions}>{props.children}</Sheet>
}

export function DialogButton(props: { onClick: () => void; primary?: boolean; children: React.ReactNode }) {
  return (
    <Button variant={props.primary ? 'primary' : 'secondary'} autoFocus={props.primary} onClick={props.onClick}>
      {props.children}
    </Button>
  )
}
