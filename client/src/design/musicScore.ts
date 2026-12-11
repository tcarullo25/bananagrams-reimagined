/**
 * The background tune as pure data: which notes start on each sixteenth-note step of a loop.
 * `music.ts` turns these into Web Audio voices; this file has no audio so it can be unit tested.
 *
 * A breezy loop in C major, I–vi–IV–V, 8 bars per section. Section A states the hook, section B
 * answers it an octave-ish higher, then the drums drop out for a 4-bar breather so it never drones.
 */

export type Voice = 'bass' | 'pad' | 'lead' | 'kick' | 'hat' | 'snap'

export interface NoteEvent {
  voice: Voice
  /** MIDI note number (drums have none). */
  midi?: number
  /** Length in steps (sixteenth notes). */
  steps: number
}

export const BPM = 108
export const STEPS_PER_BAR = 16
/** Seconds per sixteenth-note step. */
export const STEP_SECONDS = 60 / BPM / 4

// C, Am, F, G as root MIDI notes (bass register) and chord tones.
const ROOTS = [36, 45, 41, 43]
const CHORDS = [[60, 64, 67], [57, 60, 64], [57, 60, 65], [59, 62, 67]]

// Lead hooks, one entry per step of a 2-bar phrase: a scale degree offset into the chord (0–2 = chord
// tones, 3 = chord root an octave up) or null for a rest. Two phrases per section, over two chords each.
const HOOK_A: (number | null)[] = [0, null, 1, null, 2, null, 1, 2, null, null, 3, null, 2, null, null, null,
  1, null, 2, null, 3, null, 2, null, 1, null, null, 0, null, null, null, null]
const HOOK_B: (number | null)[] = [3, null, null, 2, null, 1, null, 2, 3, null, 2, null, 1, null, null, null,
  2, null, 1, null, 0, null, 1, null, 2, null, null, null, 1, null, null, null]

const BARS_A = 8
const BARS_B = 8
const BARS_BREAK = 4
export const LOOP_BARS = BARS_A + BARS_B + BARS_BREAK
export const LOOP_STEPS = LOOP_BARS * STEPS_PER_BAR

/** Every note that starts on `step` (any integer; the loop repeats). */
export function notesAt(step: number): NoteEvent[] {
  const s = ((step % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS
  const bar = Math.floor(s / STEPS_PER_BAR)
  const inBar = s % STEPS_PER_BAR
  const chord = bar % 4
  const section = bar < BARS_A ? 'A' : bar < BARS_A + BARS_B ? 'B' : 'break'
  const out: NoteEvent[] = []

  // Pad: the chord held for the bar.
  if (inBar === 0) for (const m of CHORDS[chord]) out.push({ voice: 'pad', midi: m, steps: 16 })

  // Bass: root on 1 and 3, a bounce up the octave just before 3 and 4.
  const root = ROOTS[chord]
  if (inBar === 0 || inBar === 8) out.push({ voice: 'bass', midi: root, steps: 3 })
  if (section !== 'break' && (inBar === 6 || inBar === 14)) out.push({ voice: 'bass', midi: root + 12, steps: 2 })

  if (section === 'break') return out

  // Drums: soft kick on 1 and 3, finger snap on 2 and 4, a hat on every off-beat eighth.
  if (inBar === 0 || inBar === 8 || (section === 'B' && inBar === 10)) out.push({ voice: 'kick', steps: 1 })
  if (inBar === 4 || inBar === 12) out.push({ voice: 'snap', steps: 1 })
  if (inBar % 4 === 2) out.push({ voice: 'hat', steps: 1 })

  // Lead: the hook for this section, over the chord of the current bar.
  const hook = section === 'A' ? HOOK_A : HOOK_B
  const degree = hook[(bar % 2) * STEPS_PER_BAR + inBar]
  if (degree != null) {
    const tones = CHORDS[chord]
    const midi = (degree === 3 ? tones[0] + 12 : tones[degree]) + (section === 'B' ? 12 : 0)
    out.push({ voice: 'lead', midi, steps: hookLength(hook, bar % 2 * STEPS_PER_BAR + inBar) })
  }
  return out
}

/** A lead note rings until the next note of the phrase (at most a half bar). */
function hookLength(hook: (number | null)[], i: number) {
  let n = 1
  while (n < 8 && i + n < hook.length && hook[i + n] == null) n++
  return n
}

export function midiToHz(midi: number) {
  return 440 * 2 ** ((midi - 69) / 12)
}
