/**
 * Haptics via `navigator.vibrate` (Android Chrome and most Android browsers; iOS Safari has no
 * support, so calls are silent no-ops there). On by default; the choice persists in localStorage.
 */
import { read, write } from './sound'

export type HapticName = 'place' | 'draw' | 'error'

const KEY = 'tp.haptics'
const patterns: Record<HapticName, number | number[]> = {
  place: 8,
  draw: [12, 40, 12],
  error: [30, 50, 30],
}

let enabled = read(KEY, true)

export const haptics = {
  supported: () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
  enabled: () => enabled,
  setEnabled(on: boolean) {
    enabled = on
    write(KEY, on)
  },
  play(name: HapticName) {
    if (!enabled || !haptics.supported()) return
    try { navigator.vibrate(patterns[name]) } catch { /* some browsers throw without a gesture */ }
  },
}
