import { useEffect, useMemo, useState } from 'react'
import { invalidCells, loadWords } from '../lib/assist'
import type { PlacedTileDto, RoomSettingsDto } from '../lib/contracts'

/**
 * Assist: once the word list has loaded, the cells of grid words that aren't in it (null while off
 * or loading). The list is fetched the first time Assist is on.
 */
export function useAssist(settings: RoomSettingsDto, grid: PlacedTileDto[], onLoadError: () => void) {
  const on = settings.assist === true
  const [dictionary, setDictionary] = useState<Set<string> | null>(null)
  useEffect(() => {
    if (!on || dictionary) return
    loadWords().then(setDictionary, onLoadError)
  }, [on, dictionary, onLoadError])
  return useMemo(
    () => (on && dictionary ? invalidCells(grid, dictionary, settings.minWordLength ?? 2, settings.houseWords ?? []) : null),
    [on, dictionary, grid, settings.minWordLength, settings.houseWords])
}
