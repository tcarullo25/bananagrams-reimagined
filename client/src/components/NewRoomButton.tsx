import { useState } from 'react'
import { NewRoomDialog } from './GameDialogs'

/** The TV's "New room": asks first, then closes this room and sets up a fresh one (`onNewRoom`). */
export function NewRoomButton({ onNewRoom }: { onNewRoom: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="h-11 rounded-full bg-black/25 px-[1em] font-bold active:bg-black/40"
      >
        New room
      </button>
      {asking && <NewRoomDialog onConfirm={() => { setAsking(false); onNewRoom() }} onCancel={() => setAsking(false)} />}
    </>
  )
}
