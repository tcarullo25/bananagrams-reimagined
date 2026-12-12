import { extractWords } from './board'
import type { PlacedTileDto } from './contracts'

/**
 * Assist (DESIGN.md §5, §7.2): the phone downloads the word list once (gzipped, cached by the
 * browser) and underlines invalid words live. Only a hint: the server still decides.
 */
let words: Promise<Set<string>> | null = null

export function loadWords(): Promise<Set<string>> {
  words ??= fetch('/api/words')
    .then((r) => {
      if (!r.ok) throw new Error(`Word list: HTTP ${r.status}`)
      return r.text()
    })
    .then((text) => new Set(text.split('\n')))
    .catch((e) => {
      words = null // try again next time
      throw e
    })
  return words
}

/** Keys ("x,y") of grid cells that are part of a word that isn't allowed. */
export function invalidCells(grid: PlacedTileDto[], dictionary: Set<string>, minWordLength: number, houseWords: string[] = []): Set<string> {
  const house = new Set(houseWords.map((w) => w.trim().toUpperCase()))
  const bad = new Set<string>()
  for (const w of extractWords(grid)) {
    const ok = w.text.length >= minWordLength && (dictionary.has(w.text) || house.has(w.text))
    if (!ok) for (const c of w.cells) bad.add(`${c.x},${c.y}`)
  }
  return bad
}

export interface WordCheck {
  /** Words that aren't allowed (not in the list, a house word, or too short), in grid order. */
  badWords: string[]
  /** Their cells, as "x,y" keys, for the underline. */
  cells: Set<string>
  /** Every tile joins one group (an empty grid counts as connected). */
  connected: boolean
}

/** The on-demand word check: what DONE! would complain about, without pressing it. */
export function checkGrid(grid: PlacedTileDto[], dictionary: Set<string>, minWordLength: number, houseWords: string[] = []): WordCheck {
  const house = new Set(houseWords.map((w) => w.trim().toUpperCase()))
  const badWords: string[] = []
  for (const w of extractWords(grid)) {
    if (w.text.length < minWordLength || !(dictionary.has(w.text) || house.has(w.text))) badWords.push(w.text)
  }
  return { badWords, cells: invalidCells(grid, dictionary, minWordLength, houseWords), connected: isConnected(grid) }
}

/** Every tile reaches every other through side-by-side neighbours. */
export function isConnected(grid: PlacedTileDto[]): boolean {
  if (grid.length === 0) return true
  const keys = new Set(grid.map((t) => `${t.x},${t.y}`))
  const seen = new Set<string>()
  const stack = [`${grid[0].x},${grid[0].y}`]
  while (stack.length > 0) {
    const k = stack.pop()!
    if (seen.has(k) || !keys.has(k)) continue
    seen.add(k)
    const [x, y] = k.split(',').map(Number)
    stack.push(`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`)
  }
  return seen.size === keys.size
}
