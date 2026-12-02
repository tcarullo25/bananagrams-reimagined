/**
 * Spring motion. Springs are simulated once and turned into either a CSS `linear()` easing (for
 * transitions between two states) or Web Animations keyframes (for shake / settle, which start with
 * velocity). Both run on the compositor, so there is no per-frame JavaScript.
 *
 * Every helper respects `prefers-reduced-motion`: springs collapse to an instant change.
 */

export interface SpringPreset {
  stiffness: number
  damping: number
  mass: number
}

/** Named presets. See DESIGN-SYSTEM.md §5. */
export const springs = {
  /** Pick up, select: quick with a hair of overshoot. */
  lift: { stiffness: 520, damping: 30, mass: 1 },
  /** Drop onto a cell or the rack: lands and bounces once. */
  settle: { stiffness: 700, damping: 20, mass: 1 },
  /** Invalid move: starts with velocity, rattles about four times. */
  shake: { stiffness: 900, damping: 12, mass: 1 },
  /** Valid word stamp, token press: short and firm. */
  press: { stiffness: 1000, damping: 42, mass: 1 },
  /** DRAW!/DONE! becoming available, TV spotlight. */
  pop: { stiffness: 420, damping: 15, mass: 1 },
  /** Toast sliding to a stop. */
  slip: { stiffness: 260, damping: 22, mass: 1 },
} as const satisfies Record<string, SpringPreset>

export type SpringName = keyof typeof springs

const STEP = 1 / 120

/**
 * Simulates a damped spring from `from` to `to` with initial velocity `v0` (units/s).
 * Returns positions sampled every 1/120 s until it settles, and the duration in ms.
 */
export function simulateSpring(p: SpringPreset, from = 0, to = 1, v0 = 0, maxMs = 2000) {
  const out: number[] = []
  let x = from, v = v0
  const span = Math.max(Math.abs(to - from), 1e-3, Math.abs(v0) * 0.01)
  const rest = span * 0.002
  let still = 0
  for (let t = 0; t * 1000 < maxMs; t += STEP) {
    out.push(x)
    // Semi-implicit Euler is stable at this step for our stiffness range.
    const a = (-p.stiffness * (x - to) - p.damping * v) / p.mass
    v += a * STEP
    x += v * STEP
    still = Math.abs(x - to) < rest && Math.abs(v) < rest * 10 ? still + 1 : 0
    if (still > 6) break
  }
  out.push(to)
  return { samples: out, durationMs: Math.round(out.length * STEP * 1000) }
}

const easingCache = new Map<string, { easing: string; durationMs: number }>()

/**
 * A CSS easing (`linear(...)`) and duration that reproduce the spring from 0 to 1.
 * Use for transitions between two resting states (rest → selected, rest → lifted).
 */
export function springEasing(name: SpringName) {
  const hit = easingCache.get(name)
  if (hit) return hit
  const { samples, durationMs } = simulateSpring(springs[name])
  // ~40 stops is plenty for a smooth curve and keeps the string short.
  const stride = Math.max(1, Math.floor(samples.length / 40))
  const pts: string[] = []
  for (let i = 0; i < samples.length; i += stride) pts.push(round(samples[i]))
  pts.push('1')
  const result = { easing: `linear(${pts.join(', ')})`, durationMs }
  easingCache.set(name, result)
  return result
}

/** `transition` value for the given properties using a spring. */
export function springTransition(name: SpringName, props: string[] = ['transform']) {
  if (prefersReducedMotion()) return 'none'
  const { easing, durationMs } = springEasing(name)
  return props.map((p) => `${p} ${durationMs}ms ${easing}`).join(', ')
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** Horizontal shake for an invalid move. Returns the animation, or null with reduced motion. */
export function playShake(el: Element, amplitudePx = 7) {
  if (prefersReducedMotion() || !el.animate) return null
  // Start at rest with a sideways kick; the spring rattles back to 0.
  const { samples, durationMs } = simulateSpring(springs.shake, 0, 0, amplitudePx * 40)
  const peak = Math.max(...samples.map(Math.abs)) || 1
  const frames = samples.filter((_, i) => i % 2 === 0).map((x) => ({
    translate: `${round((x / peak) * amplitudePx)}px 0`,
  }))
  return el.animate(frames, { duration: durationMs, composite: 'add' })
}

/** Drop settle: comes down from lifted scale with one small bounce. */
export function playSettle(el: Element, fromScale = 1.08) {
  if (prefersReducedMotion() || !el.animate) return null
  const { samples, durationMs } = simulateSpring(springs.settle, fromScale, 1)
  const frames = samples.filter((_, i) => i % 2 === 0).map((s) => ({ scale: `${round(s)}` }))
  return el.animate(frames, { duration: durationMs })
}

/** One springy pop (scale 1 → overshoot → 1). Used when a token becomes available. */
export function playPop(el: Element, amount = 0.12) {
  if (prefersReducedMotion() || !el.animate) return null
  const { samples, durationMs } = simulateSpring(springs.pop, 0, 0, amount * 30)
  const frames = samples.filter((_, i) => i % 2 === 0).map((s) => ({ scale: `${round(1 + s)}` }))
  return el.animate(frames, { duration: durationMs })
}

/** Press down and back: valid-word stamp, token press. */
export function playPress(el: Element, depthPx = 2) {
  if (prefersReducedMotion() || !el.animate) return null
  const { samples, durationMs } = simulateSpring(springs.press, 0, 0, depthPx * 60)
  const frames = samples.filter((_, i) => i % 2 === 0).map((y) => ({ translate: `0 ${round(Math.max(0, y))}px` }))
  return el.animate(frames, { duration: durationMs, composite: 'add' })
}

/** Toast arrival: slides a short way and stops. */
export function playSlip(el: Element, fromY = -24) {
  if (prefersReducedMotion() || !el.animate) return null
  const { samples, durationMs } = simulateSpring(springs.slip, fromY, 0)
  const frames = samples.filter((_, i) => i % 2 === 0).map((y) => ({ translate: `0 ${round(y)}px` }))
  return el.animate(frames, { duration: durationMs, composite: 'add' })
}

/** Tilt in degrees for a drag moving at `vx` px/ms (positive = right). Clamped to ±6°. */
export function dragTilt(vxPxPerMs: number) {
  return Math.max(-6, Math.min(6, vxPxPerMs * 12))
}

function round(n: number) {
  return String(Math.round(n * 1000) / 1000)
}

/**
 * Publishes the spring curves as CSS variables (`--tp-tile-tx`, `--tp-press-tx`, `--tp-mark-tx`)
 * that design.css uses for its transitions, and keeps them in step with the reduced-motion setting.
 * Called once when the design kit is imported.
 */
export function installSpringVars(root: HTMLElement | undefined = globalThis.document?.documentElement) {
  if (!root) return
  const apply = () => {
    root.style.setProperty('--tp-tile-tx', springTransition('lift', ['transform', 'opacity']))
    root.style.setProperty('--tp-press-tx', springTransition('press', ['transform']))
    root.style.setProperty('--tp-mark-tx', springTransition('press', ['transform']))
  }
  apply()
  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', apply)
}
