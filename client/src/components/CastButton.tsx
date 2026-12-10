import { Button, Icon } from '../design'
import { useCastToTv } from '../hooks/useCastToTv'
import { tvUrl } from '../lib/cast'

/**
 * "Show on a TV": casts this room's TV screen to a Chromecast or Google TV (Chrome only; hidden elsewhere).
 * `round`: the TV header's small icon button. Otherwise a full-width lobby button.
 */
export function CastButton({ code, onError, round = false, className }: {
  code: string; onError: (text: string) => void; round?: boolean; className?: string
}) {
  const tv = useCastToTv(tvUrl(location.origin, code), onError)
  if (!tv.available) return null
  const on = tv.state !== 'idle'
  const label = tv.state === 'connected' ? 'Stop showing on the TV' : tv.state === 'connecting' ? 'Connecting to the TV…' : 'Show on a TV'
  const onClick = on ? tv.stop : tv.cast
  if (round) {
    return (
      <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick} data-testid="cast-tv"
        className={`flex h-11 w-11 items-center justify-center rounded-full ${on ? 'bg-action text-ink' : 'bg-black/25 active:bg-black/40'}`}>
        <Icon name="cast" />
      </button>
    )
  }
  return (
    <Button onClick={onClick} aria-pressed={on} data-testid="cast-tv" className={`gap-2 ${className ?? ''}`}>
      <Icon name="cast" /> {label}
    </Button>
  )
}
