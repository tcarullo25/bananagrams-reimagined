/**
 * Cast to TV: the page a TV opens to show an existing room (it joins as the TV, never creating a room).
 * Uses whatever address this device opened, as the QR code does.
 */
export function tvUrl(origin: string, code: string): string {
  return `${origin}/host?room=${encodeURIComponent(code)}`
}

/** A room code from `/host?room=…`, cleaned up, or null when there isn't a usable one. */
export function roomFromHostQuery(value: string | null): string | null {
  const code = value?.trim().toUpperCase() ?? ''
  return /^[A-Z]{4}$/.test(code) ? code : null
}
