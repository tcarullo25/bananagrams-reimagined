import { Icon } from '../design'
import { useMusicToggle } from '../hooks/useMusic'

/** Round icon button that turns the background music on and off (the same switch as in Settings). */
export function MusicButton({ className = 'active:bg-black/20' }: { className?: string }) {
  const [on, setOn] = useMusicToggle()
  return (
    <button type="button" aria-label={on ? 'Turn music off' : 'Turn music on'} aria-pressed={on} title="Music"
      onClick={() => setOn(!on)}
      className={`relative flex h-11 w-11 items-center justify-center rounded-full ${className} ${on ? '' : 'opacity-60'}`}>
      <Icon name="music" />
      {!on && <span aria-hidden className="absolute h-0.5 w-7 rotate-45 rounded bg-current" />}
    </button>
  )
}
