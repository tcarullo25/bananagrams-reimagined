/**
 * Theme Race (pure): which grid words are on theme, whether the theme still blocks DRAW!/DONE!,
 * and the theme list for the picker. The server decides; this mirrors its rule so phones can show
 * progress live: a theme word is any grid word in the round's list (plurals included), each counted once.
 */
import { extractWords } from './board'
import type { PlacedTileDto, RoundThemeDto, ThemeSummaryDto } from './contracts'

export interface ThemeProgress {
  /** Distinct theme words on the grid, A→Z. */
  words: string[]
  /** Keys ("x,y") of cells in a theme word, for the gold mark. */
  cells: Set<string>
  count: number
  needed: number
  met: boolean
}

export function themeProgress(grid: PlacedTileDto[], theme: RoundThemeDto, list: ReadonlySet<string> = new Set(theme.words)): ThemeProgress {
  const words = new Set<string>()
  const cells = new Set<string>()
  for (const w of extractWords(grid)) {
    if (!list.has(w.text)) continue
    words.add(w.text)
    for (const c of w.cells) cells.add(`${c.x},${c.y}`)
  }
  const sorted = [...words].sort()
  return { words: sorted, cells, count: sorted.length, needed: theme.wordsNeeded, met: sorted.length >= theme.wordsNeeded }
}

/** True when the theme is what keeps the big button from working (DRAW! only with the draw gate). */
export function themeBlocks(theme: RoundThemeDto | null | undefined, progress: ThemeProgress | null, primary: 'DRAW!' | 'DONE!'): boolean {
  if (!theme || !progress || progress.met) return false
  return primary === 'DONE!' || theme.gate === 'DrawAndDone'
}

/** "2 more Holidays words" */
export const themeShortText = (name: string, missing: number) => `${missing} more ${name} word${missing === 1 ? '' : 's'}`

let themes: Promise<ThemeSummaryDto[]> | null = null

/** The themes to pick from (GET /api/themes), fetched once. */
export function loadThemes(): Promise<ThemeSummaryDto[]> {
  themes ??= fetch('/api/themes')
    .then((r) => {
      if (!r.ok) throw new Error(`Themes: HTTP ${r.status}`)
      return r.json() as Promise<ThemeSummaryDto[]>
    })
    .catch((e) => {
      themes = null // try again next time
      throw e
    })
  return themes
}
