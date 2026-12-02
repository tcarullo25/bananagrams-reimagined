import { useState } from 'react'
import { Link } from 'react-router'
import { haptics, sound, TableSurface } from '../design'
import { session } from '../lib/session'

/** Device settings (this phone or computer only): name, sound, vibration. */
export function SettingsPage() {
  const [soundOn, setSoundOn] = useState(sound.enabled())
  const [hapticsOn, setHapticsOn] = useState(haptics.enabled())
  const [name, setName] = useState(() => session.name() ?? '')

  return (
    <TableSurface className="min-h-dvh flex flex-col items-center justify-center-safe p-6">
      <h1 className="tp-display text-4xl">Settings</h1>
      <p className="mt-2 opacity-80">These apply to this device only.</p>
      <div className="mt-8 grid w-full max-w-xs gap-6">
        <label className="grid gap-1.5">
          <span className="font-semibold">Your name</span>
          <input value={name} maxLength={16} onChange={(e) => setName(e.target.value)}
            onBlur={() => { if (name.trim()) session.saveName(name.trim()) }}
            className="w-full min-w-0 rounded-xl bg-tile px-4 py-3 text-lg font-semibold text-ink outline-none ring-action focus:ring-4" />
          <span className="text-xs opacity-70">Used when you join a room.</span>
        </label>
        <Toggle label="Sound effects" on={soundOn}
          onChange={(v) => { sound.setEnabled(v); setSoundOn(v); if (v) sound.play('clack') }} />
        <Toggle label="Vibration" on={hapticsOn} note={haptics.supported() ? undefined : "This device can't vibrate."}
          onChange={(v) => { haptics.setEnabled(v); setHapticsOn(v); if (v) haptics.play('place') }} />
      </div>
      <Link to="/" className="tp-button mt-10" data-variant="ghost">Done</Link>
    </TableSurface>
  )
}

function Toggle({ label, on, note, onChange }: { label: string; on: boolean; note?: string; onChange: (v: boolean) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="font-semibold">{label}</span>
        <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
          className={`relative h-8 w-14 rounded-full transition-colors ${on ? 'bg-action' : 'bg-black/30'}`}>
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-tile shadow transition-[left] ${on ? 'left-7' : 'left-1'}`} />
        </button>
      </div>
      {note && <p className="mt-1 text-xs opacity-70">{note}</p>}
    </div>
  )
}
