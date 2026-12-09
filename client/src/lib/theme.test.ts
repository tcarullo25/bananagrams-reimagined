import { describe, expect, it } from 'vitest'
import type { PlacedTileDto, RoundThemeDto } from './contracts'
import { themeBlocks, themeProgress, themeShortText } from './theme'

const theme = (over: Partial<RoundThemeDto> = {}): RoundThemeDto => ({
  id: 'pets', name: 'Pets', blurb: '', wordsNeeded: 2, gate: 'Done', words: ['CAT', 'CATS', 'DOG'], ...over,
})

/** Tiles for a word laid across (or down) from (x, y). */
const word = (text: string, x: number, y: number, down = false, firstId = 0): PlacedTileDto[] =>
  [...text].map((letter, i) => ({ id: firstId + i, letter, x: down ? x : x + i, y: down ? y + i : y }))

describe('themeProgress', () => {
  it('counts each theme word once and marks its cells', () => {
    // CATS across, then CAT again further down (not connected: progress doesn't care), TEN off theme.
    const grid = [...word('CATS', 0, 0), ...word('CAT', 0, 2, false, 10), ...word('TEN', 0, 4, false, 20)]
    const p = themeProgress(grid, theme())
    expect(p.words).toEqual(['CAT', 'CATS'])
    expect(p.count).toBe(2)
    expect(p.met).toBe(true)
    expect(p.cells.has('3,0')).toBe(true)
    expect(p.cells.has('0,4')).toBe(false)
  })

  it('is not met while short', () => {
    expect(themeProgress(word('DOG', 0, 0), theme()).met).toBe(false)
  })
})

describe('themeBlocks', () => {
  const short = themeProgress(word('DOG', 0, 0), theme())
  it('blocks DONE! while short, and DRAW! only with the draw gate', () => {
    expect(themeBlocks(theme(), short, 'DONE!')).toBe(true)
    expect(themeBlocks(theme(), short, 'DRAW!')).toBe(false)
    expect(themeBlocks(theme({ gate: 'DrawAndDone' }), short, 'DRAW!')).toBe(true)
  })
  it('never blocks without a theme or once met', () => {
    expect(themeBlocks(null, null, 'DONE!')).toBe(false)
    expect(themeBlocks(theme({ wordsNeeded: 1 }), themeProgress(word('DOG', 0, 0), theme({ wordsNeeded: 1 })), 'DONE!')).toBe(false)
  })
})

it('says how many words are missing', () => {
  expect(themeShortText('Pets', 1)).toBe('1 more Pets word')
  expect(themeShortText('Pets', 2)).toBe('2 more Pets words')
})
