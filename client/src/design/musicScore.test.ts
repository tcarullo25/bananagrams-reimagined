import { describe, expect, it } from 'vitest'
import { LOOP_STEPS, STEPS_PER_BAR, midiToHz, notesAt } from './musicScore'

describe('musicScore', () => {
  it('repeats every loop, negative steps included', () => {
    for (const s of [0, 5, 37, 200]) expect(notesAt(s + LOOP_STEPS)).toEqual(notesAt(s))
    expect(notesAt(-1)).toEqual(notesAt(LOOP_STEPS - 1))
  })

  it('starts every bar with a chord and a bass note', () => {
    for (let bar = 0; bar < LOOP_STEPS / STEPS_PER_BAR; bar++) {
      const n = notesAt(bar * STEPS_PER_BAR)
      expect(n.filter((e) => e.voice === 'pad')).toHaveLength(3)
      expect(n.some((e) => e.voice === 'bass')).toBe(true)
    }
  })

  it('has a quiet break with no drums or lead at the end of the loop', () => {
    const last = LOOP_STEPS - 4 * STEPS_PER_BAR
    for (let s = last; s < LOOP_STEPS; s++) {
      expect(notesAt(s).some((e) => e.voice === 'lead' || e.voice === 'kick' || e.voice === 'hat')).toBe(false)
    }
  })

  it('keeps notes in a pleasant range with positive lengths', () => {
    for (let s = 0; s < LOOP_STEPS; s++) {
      for (const e of notesAt(s)) {
        expect(e.steps).toBeGreaterThan(0)
        if (e.midi != null) { expect(e.midi).toBeGreaterThanOrEqual(36); expect(e.midi).toBeLessThanOrEqual(88) }
      }
    }
  })

  it('maps A4 to 440 Hz', () => {
    expect(midiToHz(69)).toBe(440)
    expect(midiToHz(81)).toBeCloseTo(880)
  })
})
