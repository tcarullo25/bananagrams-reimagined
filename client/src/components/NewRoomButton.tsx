import { useState } from 'react'
import { EndRoundDialog, NewRoomDialog } from './GameDialogs'

/** The TV's "New room": asks first, then closes this room and sets up a fresh one (`onNewRoom`). */
export function NewRoomButton({ onNewRoom }: { onNewRoom: () => void }) {
  return <ConfirmedButton label="New room" onConfirm={onNewRoom} dialog={NewRoomDialog} />
}

/** The TV's "End round": asks first, then stops the round in progress (nobody wins it). */
export function EndRoundButton({ onEndRound }: { onEndRound: () => void }) {
  return <ConfirmedButton label="End round" onConfirm={onEndRound} dialog={EndRoundDialog} />
}

type DialogProps = { onConfirm: () => void; onCancel: () => void }

/** A TV header button that asks before it acts. */
function ConfirmedButton({ label, onConfirm, dialog: Dialog }: {
  label: string; onConfirm: () => void; dialog: (p: DialogProps) => React.ReactNode
}) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="h-11 rounded-full bg-black/25 px-[1em] font-bold active:bg-black/40"
      >
        {label}
      </button>
      {asking && <Dialog onConfirm={() => { setAsking(false); onConfirm() }} onCancel={() => setAsking(false)} />}
    </>
  )
}
