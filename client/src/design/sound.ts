/**
 * Tiny synthesized sound kit (Web Audio, no files). Off by default; the choice persists in
 * localStorage. The AudioContext is only created on the first `play()` after sound is turned on,
 * which in practice is always inside a user gesture.
 */

export type SoundName = 'clack' | 'shff' | 'error'

const KEY = 'tp.sound'
let ctx: AudioContext | null = null
let enabled = read(KEY, false)
const listeners = new Set<(on: boolean) => void>()

export const sound = {
  enabled: () => enabled,
  setEnabled(on: boolean) {
    enabled = on
    write(KEY, on)
    listeners.forEach((l) => l(on))
    if (on) audio()?.resume().catch(() => {})
  },
  /** Subscribe to on/off changes. Returns an unsubscribe function. */
  subscribe(fn: (on: boolean) => void) {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  },
  play(name: SoundName) {
    if (!enabled) return
    const ac = audio()
    if (!ac) return
    if (ac.state === 'suspended') void ac.resume()
    const t = ac.currentTime + 0.005
    if (name === 'clack') clack(ac, t)
    else if (name === 'shff') shff(ac, t)
    else errorBlips(ac, t)
  },
}

/** The page's one AudioContext (shared with `music.ts`), created on first use; null without Web Audio. */
export function audio(): AudioContext | null {
  if (ctx) return ctx
  const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined
  if (!AC) return null
  ctx = new AC()
  return ctx
}

let noiseBuf: AudioBuffer | null = null
function noise(ac: AudioContext) {
  if (noiseBuf) return noiseBuf
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noiseBuf
}

/** A piece set down on a table: a bright click plus a short woody knock. */
function clack(ac: AudioContext, t: number) {
  const src = ac.createBufferSource()
  src.buffer = noise(ac)
  const bp = ac.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 2600
  bp.Q.value = 1.4
  const g = ac.createGain()
  g.gain.setValueAtTime(0.5, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.035)
  src.connect(bp).connect(g).connect(ac.destination)
  src.start(t, Math.random() * 0.3, 0.05)

  const knock = ac.createOscillator()
  knock.type = 'triangle'
  knock.frequency.setValueAtTime(420, t)
  knock.frequency.exponentialRampToValueAtTime(180, t + 0.05)
  const kg = ac.createGain()
  kg.gain.setValueAtTime(0.35, t)
  kg.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
  knock.connect(kg).connect(ac.destination)
  knock.start(t)
  knock.stop(t + 0.08)
}

/** A tile sliding out of the pool: band-passed noise sweeping upward. */
function shff(ac: AudioContext, t: number) {
  const src = ac.createBufferSource()
  src.buffer = noise(ac)
  const bp = ac.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = 0.9
  bp.frequency.setValueAtTime(900, t)
  bp.frequency.exponentialRampToValueAtTime(3800, t + 0.22)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.32, t + 0.05)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
  src.connect(bp).connect(g).connect(ac.destination)
  src.start(t, 0, 0.26)
}

/** Two low, soft blips: "nope". */
function errorBlips(ac: AudioContext, t: number) {
  for (const [dt, f] of [[0, 220], [0.11, 165]] as const) {
    const o = ac.createOscillator()
    o.type = 'square'
    o.frequency.value = f
    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 900
    const g = ac.createGain()
    g.gain.setValueAtTime(0.0001, t + dt)
    g.gain.exponentialRampToValueAtTime(0.14, t + dt + 0.01)
    g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.09)
    o.connect(lp).connect(g).connect(ac.destination)
    o.start(t + dt)
    o.stop(t + dt + 0.1)
  }
}

export function read(key: string, fallback: boolean) {
  try {
    const v = globalThis.localStorage?.getItem(key)
    return v == null ? fallback : v === '1'
  } catch { return fallback }
}

export function write(key: string, on: boolean) {
  try { globalThis.localStorage?.setItem(key, on ? '1' : '0') } catch { /* private mode */ }
}
