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
