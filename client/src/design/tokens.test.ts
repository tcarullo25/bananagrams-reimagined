import { describe, expect, it } from 'vitest'
import { simulateSpring, springEasing, springs } from './motion'
import { color, players, tileLetterSize } from './tokens'

// Node's fs, typed locally: the app tsconfig has no Node types, and Vitest returns '' for CSS ?raw.
const { readFileSync } = (await import('node:' + 'fs')) as { readFileSync(p: URL, enc: 'utf8'): string }
const css = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8')

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

describe('design tokens', () => {
  it('CSS variables match tokens.ts', () => {
    const design = css('./design.css'), theme = css('./theme.css')
    for (const [name, hex] of Object.entries(color)) {
      expect(design, `--tp-${kebab(name)}`).toContain(`--tp-${kebab(name)}: ${hex};`)
      expect(theme, `--color-${kebab(name)}`).toContain(`--color-${kebab(name)}: ${hex};`)
    }
    players.forEach((p, i) => expect(theme).toContain(`--color-player-${i + 1}: ${p.hex};`))
  })

  it('has 8 distinct players with distinct shapes', () => {
    expect(new Set(players.map((p) => p.hex)).size).toBe(8)
    expect(new Set(players.map((p) => p.shape)).size).toBe(8)
  })

  it('never sets a tile letter under 20px', () => {
    for (const s of [12, 20, 30, 34, 44, 88]) expect(tileLetterSize(s)).toBeGreaterThanOrEqual(20)
  })
})

describe('springs', () => {
  it('every preset settles at its target within 2s', () => {
    for (const p of Object.values(springs)) {
      const { samples, durationMs } = simulateSpring(p)
      expect(samples.at(-1)).toBe(1)
      expect(durationMs).toBeLessThan(2000)
    }
  })

  it('settle overshoots (bounces), press barely does', () => {
    const peak = (n: keyof typeof springs) => Math.max(...simulateSpring(springs[n]).samples)
    expect(peak('settle')).toBeGreaterThan(1.2)
    expect(peak('press')).toBeLessThan(1.1)
  })

  it('emits a CSS linear() easing', () => {
    const { easing, durationMs } = springEasing('lift')
    expect(easing).toMatch(/^linear\(0, .*, 1\)$/)
    expect(durationMs).toBeGreaterThan(100)
  })
})
