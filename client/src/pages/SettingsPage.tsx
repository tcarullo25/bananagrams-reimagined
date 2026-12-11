import { useState } from 'react'
import { Link } from 'react-router'
import { Page, TextField } from '../components/Page'
import { haptics, sound } from '../design'
import { useMusicToggle } from '../hooks/useMusic'
import { session } from '../lib/session'

/** Device settings (this phone or computer only): name, sound, music, vibration. */
export function SettingsPage() {
  const [soundOn, setSoundOn] = useState(sound.enabled())
  const [musicOn, setMusicOn] = useMusicToggle()
  const [hapticsOn, setHapticsOn] = useState(haptics.enabled())
  const [name, setName] = useState(() => session.name() ?? '')

  return (
    <Page>
      <h1 className="tp-display text-4xl">Settings</h1>
      <p className="mt-2 opacity-80">These apply to this device only.</p>
      <div className="mt-8 grid w-full max-w-xs gap-6">
        <TextField label="Your name" value={name} maxLength={16} onChange={(e) => setName(e.target.value)}
          onBlur={() => { if (name.trim()) session.saveName(name.trim()) }}
          hint={<span className="text-xs opacity-70">Used when you join a room.</span>} />
        <Toggle label="Sound effects" on={soundOn}
          onChange={(v) => { sound.setEnabled(v); setSoundOn(v); if (v) sound.play('clack') }} />
        <Toggle label="Music" on={musicOn} note="Plays during a round." onChange={setMusicOn} />
        <Toggle label="Vibration" on={hapticsOn} note={haptics.supported() ? undefined : "This device can't vibrate."}
          onChange={(v) => { haptics.setEnabled(v); setHapticsOn(v); if (v) haptics.play('place') }} />
      </div>
      <Link to="/" className="tp-button mt-10" data-variant="ghost">Done</Link>
    </Page>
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
