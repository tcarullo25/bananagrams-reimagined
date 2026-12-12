import { useCallback, useEffect, useMemo, useState } from 'react'
import { checkGrid, invalidCells, loadWords } from '../lib/assist'
import type { PlacedTileDto, RoomSettingsDto } from '../lib/contracts'
import { wordCheckMessage } from '../lib/messages'

/**
 * Assist: once the word list has loaded, the cells of grid words that aren't in it (null while off
 * or loading). The list is fetched the first time Assist is on, or the first time the player checks.
 *
 * `check()` is the on-demand version (the rack's Check button): it underlines the bad words until the
 * grid changes and says what it found in a toast.
 */
export function useAssist(settings: RoomSettingsDto, grid: PlacedTileDto[], toast: (text: string, tone: 'info' | 'success' | 'error') => void) {
  const on = settings.assist === true
  const minLength = settings.minWordLength ?? 2
  const houseWords = settings.houseWords
  const [dictionary, setDictionary] = useState<Set<string> | null>(null)
  // The last check's underline, shown only while the grid is the one it checked.
  const [checked, setChecked] = useState<{ key: string; cells: Set<string> } | null>(null)
  const key = useMemo(() => gridKey(grid), [grid])
  const loadError = useCallback(() => toast("Couldn't load the word list.", 'info'), [toast])
  useEffect(() => {
    if (!on || dictionary) return
    loadWords().then(setDictionary, loadError)
  }, [on, dictionary, loadError])

  const live = useMemo(
    () => (on && dictionary ? invalidCells(grid, dictionary, minLength, houseWords ?? []) : null),
    [on, dictionary, grid, minLength, houseWords])

  const check = useCallback(() => {
    loadWords().then((dict) => {
      setDictionary(dict)
      const result = checkGrid(grid, dict, minLength, houseWords ?? [])
      setChecked({ key: gridKey(grid), cells: result.cells })
      const { text, ok } = wordCheckMessage(result, grid.length, minLength)
      toast(text, ok ? 'success' : 'info')
    }, loadError)
  }, [grid, minLength, houseWords, toast, loadError])

  const cells = live ?? (checked && checked.key === key ? checked.cells : null)
  return { cells, check }
}

/** Letters and squares only: the board is rebuilt on unrelated updates, so compare what's on it. */
function gridKey(grid: PlacedTileDto[]): string {
  return grid.map((t) => `${t.letter}${t.x},${t.y}`).sort().join(' ')
}
