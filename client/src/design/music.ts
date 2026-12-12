/**
 * Background music, synthesized live from `musicScore.ts` (no audio files, nothing to host).
 * On by default; the choice persists in localStorage. It plays only while some screen asks for it
 * (`want`) *and* it is turned on, and pauses while the tab is hidden.
 */
import { LOOP_STEPS, STEP_SECONDS, midiToHz, notesAt, type NoteEvent } from './musicScore'
import { audio, read, write } from './sound'

const KEY = 'tp.music'
const VOLUME = 0.16
// Notes are booked this far ahead on the audio clock, so a busy main thread (a DRAW re-renders the
// whole board: 100–200 ms on a slow phone) doesn't make them late. Short lookaheads stumbled on every DRAW.
const LOOKAHEAD = 0.6
const TICK_MS = 30

let enabled = read(KEY, true)
let wanted = 0
let timer: ReturnType<typeof setInterval> | null = null
let master: GainNode | null = null
let step = 0
let nextTime = 0
const listeners = new Set<(on: boolean) => void>()

export const music = {
  enabled: () => enabled,
  setEnabled(on: boolean) {
    enabled = on
    write(KEY, on)
    listeners.forEach((l) => l(on))
    update()
  },
  subscribe(fn: (on: boolean) => void) {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  },
  /** A screen wants music while it is showing (if it is turned on). Returns the release function. */
  want() {
    wanted++
    update()
    let released = false
    return () => {
      if (released) return
      released = true
      wanted--
      update()
    }
  },
}

function update() {
  const play = enabled && wanted > 0 && (typeof document === 'undefined' || document.visibilityState === 'visible')
  if (play) start()
  else stop()
}

function start() {
  if (timer) return
  const ac = audio()
  if (!ac) return
  if (ac.state === 'suspended') void ac.resume().catch(() => {})
  master = ac.createGain()
  master.gain.setValueAtTime(0.0001, ac.currentTime)
  master.gain.exponentialRampToValueAtTime(VOLUME, ac.currentTime + 1.2)
  master.connect(ac.destination)
  nextTime = ac.currentTime + 0.1
  timer = setInterval(() => schedule(ac), TICK_MS)
}

function stop() {
  if (!timer) return
  clearInterval(timer)
  timer = null
  const ac = audio()
  const m = master
  master = null
  if (ac && m) {
    m.gain.cancelScheduledValues(ac.currentTime)
    m.gain.setValueAtTime(m.gain.value, ac.currentTime)
    m.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.4)
    setTimeout(() => m.disconnect(), 500)
  }
}

function schedule(ac: AudioContext) {
  if (!master) return
  // After a stall (a busy main thread), skip ahead instead of playing a burst of late notes.
  if (nextTime < ac.currentTime - 0.2) nextTime = ac.currentTime + 0.05
  while (nextTime < ac.currentTime + LOOKAHEAD) {
    for (const n of notesAt(step)) voice(ac, master, n, nextTime)
    step = (step + 1) % LOOP_STEPS
    nextTime += STEP_SECONDS
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', update)
  // iOS keeps an AudioContext made outside a tap suspended: wake it on the next tap.
  document.addEventListener('pointerdown', () => {
    if (timer) { const ac = audio(); if (ac?.state === 'suspended') void ac.resume().catch(() => {}) }
  }, { capture: true })
}

function voice(ac: AudioContext, out: AudioNode, n: NoteEvent, t: number) {
  const len = n.steps * STEP_SECONDS
  switch (n.voice) {
    case 'pad': return tone(ac, out, 'triangle', midiToHz(n.midi!), t, len, 0.045, 0.12, 1400)
    case 'bass': return tone(ac, out, 'triangle', midiToHz(n.midi!), t, len, 0.3, 0.01, 900)
    case 'lead': return tone(ac, out, 'square', midiToHz(n.midi!), t, len, 0.06, 0.01, 2400)
    case 'kick': return kick(ac, out, t)
    case 'hat': return noiseHit(ac, out, t, 'highpass', 7000, 0.035, 0.05)
    case 'snap': return noiseHit(ac, out, t, 'bandpass', 1900, 0.06, 0.12)
  }
}

function tone(ac: AudioContext, out: AudioNode, type: OscillatorType, hz: number, t: number, len: number,
  peak: number, attack: number, cutoff: number) {
  const o = ac.createOscillator()
  o.type = type
  o.frequency.value = hz
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = cutoff
  const g = ac.createGain()
  const end = t + Math.max(len, attack + 0.05)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(peak * 0.5, end - 0.03)
  g.gain.exponentialRampToValueAtTime(0.0001, end + 0.08)
  o.connect(lp).connect(g).connect(out)
  o.start(t)
  o.stop(end + 0.1)
}

function kick(ac: AudioContext, out: AudioNode, t: number) {
  const o = ac.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(130, t)
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.45, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + 0.2)
}

let noiseBuf: AudioBuffer | null = null
function noiseHit(ac: AudioContext, out: AudioNode, t: number, type: BiquadFilterType, hz: number, len: number, peak: number) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = ac.createBufferSource()
  src.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.value = hz
  const g = ac.createGain()
  g.gain.setValueAtTime(peak, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + len)
  src.connect(f).connect(g).connect(out)
  src.start(t, 0, len + 0.01)
}
