/**
 * Tiny synthesized sound kit (Web Audio, no files). On by default; the choice persists in
 * localStorage. The AudioContext is only created on the first `play()` after sound is turned on,
 * which in practice is always inside a user gesture.
 */

export type SoundName = 'clack' | 'shff' | 'error' | 'lift' | 'swap' | 'go' | 'win' | 'lose' | 'freeze' | 'ping'

const KEY = 'tp.sound'
let ctx: AudioContext | null = null
let enabled = read(KEY, true)
const listeners = new Set<(on: boolean) => void>()
// The same sound twice within 40 ms plays once (e.g. "return all" lifts 21 tiles at once).
const lastAt: Partial<Record<SoundName, number>> = {}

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
    if (t - (lastAt[name] ?? -1) < 0.04) return
    lastAt[name] = t
    SOUNDS[name](ac, t)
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

/** A tone with an optional pitch glide and a quick-attack, exponential-decay envelope. */
function blip(ac: AudioContext, t: number, hz: number, len: number, peak: number, type: OscillatorType = 'triangle', toHz?: number) {
  const o = ac.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(hz, t)
  if (toHz) o.frequency.exponentialRampToValueAtTime(toHz, t + len)
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 3200
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008)
  g.gain.exponentialRampToValueAtTime(0.001, t + len)
  o.connect(lp).connect(g).connect(ac.destination)
  o.start(t)
  o.stop(t + len + 0.02)
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** A run of notes, `gap` seconds apart; the last one rings for `tail`. */
function run(ac: AudioContext, t: number, notes: number[], gap: number, tail: number, peak: number, type: OscillatorType = 'triangle') {
  notes.forEach((m, i) => blip(ac, t + i * gap, hz(m), i === notes.length - 1 ? tail : gap * 1.6, peak, type))
}

const SOUNDS: Record<SoundName, (ac: AudioContext, t: number) => void> = {
  clack,
  shff,
  error: errorBlips,
  /** A tile lifted back to the rack: a light upward tick. */
  lift: (ac, t) => blip(ac, t, 620, 0.06, 0.2, 'triangle', 980),
  /** SWAP: two tones crossing over, plus the pool's slide. */
  swap: (ac, t) => {
    blip(ac, t, 330, 0.22, 0.12, 'triangle', 880)
    blip(ac, t, 880, 0.22, 0.12, 'triangle', 330)
    shff(ac, t + 0.06)
  },
  /** GO!: a bright rising arpeggio. */
  go: (ac, t) => {
    run(ac, t, [72, 76, 79, 84], 0.07, 0.4, 0.14, 'square')
    run(ac, t, [60, 64, 67, 72], 0.07, 0.4, 0.12)
  },
  /** A win: a little fanfare ending on a held major chord. */
  win: (ac, t) => {
    run(ac, t, [67, 72, 76, 79], 0.09, 0.2, 0.13, 'square')
    for (const m of [72, 76, 79, 84]) blip(ac, t + 0.4, hz(m), 0.9, 0.08, 'square')
    blip(ac, t + 0.4, hz(48), 0.9, 0.25)
  },
  /** Someone else won: a friendly "aww" down two steps. */
  lose: (ac, t) => {
    blip(ac, t, hz(67), 0.28, 0.12, 'triangle', hz(66))
    blip(ac, t + 0.3, hz(64), 0.28, 0.12, 'triangle', hz(63))
    blip(ac, t + 0.6, hz(60), 0.7, 0.14, 'triangle', hz(58))
  },
  /** Frozen: icy high chimes tumbling down. */
  freeze: (ac, t) => {
    ;[96, 91, 93, 88, 89, 84].forEach((m, i) => blip(ac, t + i * 0.055, hz(m), 0.35, 0.05, 'sine'))
  },
  /** A teammate's ping: a two-tone bell. */
  ping: (ac, t) => {
    blip(ac, t, hz(88), 0.5, 0.1, 'sine')
    blip(ac, t, hz(100), 0.3, 0.03, 'sine')
    blip(ac, t + 0.12, hz(84), 0.6, 0.1, 'sine')
  },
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
