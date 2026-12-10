import { useCallback, useEffect, useMemo, useState } from 'react'

// The Presentation API (Chrome's Cast menu) isn't in TypeScript's DOM types: just the parts used here.
interface Availability { value: boolean; onchange: (() => void) | null }
interface Connection { state: string; onconnect: (() => void) | null; onclose: (() => void) | null; onterminate: (() => void) | null; terminate(): void }
interface Request { getAvailability(): Promise<Availability>; start(): Promise<Connection> }
type RequestCtor = new (urls: string[]) => Request

export type CastState = 'idle' | 'connecting' | 'connected'

/**
 * Cast a page to a TV with the Presentation API: Chrome (desktop) shows its own device picker and streams
 * the page to a Chromecast or Google TV. No Cast SDK or receiver app: Chrome renders the page itself.
 * `available` is true when Chrome sees a device, or can't tell (it may not watch for them all the time);
 * false in other browsers and on plain http (the API needs https or localhost).
 */
export function useCastToTv(url: string | null, onError: (text: string) => void) {
  const request = useMemo(() => {
    const Ctor = (globalThis as { PresentationRequest?: RequestCtor }).PresentationRequest
    // Not on the TV itself (a cast page is a presentation receiver), and not where the API is missing.
    const onTv = !!(navigator as { presentation?: { receiver?: unknown } }).presentation?.receiver
    if (!url || !Ctor || !window.isSecureContext || onTv) return null
    try { return new Ctor([url]) } catch { return null }
  }, [url])
  const [seen, setSeen] = useState(false)
  const [state, setState] = useState<CastState>('idle')
  const [connection, setConnection] = useState<Connection | null>(null)

  useEffect(() => {
    if (!request) return
    let live = true
    let availability: Availability | null = null
    request.getAvailability().then((a) => {
      if (!live) return
      availability = a
      setSeen(a.value)
      a.onchange = () => setSeen(a.value)
    }, (e: DOMException) => { if (live) setSeen(e?.name === 'NotSupportedError') })
    return () => {
      live = false
      if (availability) availability.onchange = null
    }
  }, [request])

  const cast = useCallback(() => {
    if (!request) return
    setState('connecting')
    request.start().then((c) => {
      setConnection(c)
      setState(c.state === 'connected' ? 'connected' : 'connecting')
      c.onconnect = () => setState('connected')
      c.onclose = c.onterminate = () => { setState('idle'); setConnection(null) }
    }, (e: DOMException) => {
      setState('idle')
      // Closing Chrome's device picker is a cancel, not an error.
      if (e?.name !== 'NotAllowedError' && e?.name !== 'AbortError') onError("Couldn't reach the TV. Try your browser's Cast menu instead.")
    })
  }, [request, onError])

  const stop = useCallback(() => { connection?.terminate() }, [connection])

  return { available: request !== null && seen, state, cast, stop }
}
