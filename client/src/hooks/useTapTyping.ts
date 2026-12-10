import { useCallback, useRef, useState } from 'react'

interface Keyboard {
  active: boolean
  clickCell: (cell: { x: number; y: number }) => void
  type: (letter: string) => void
  deactivate: () => void
}

/**
 * Tap-to-type on touch screens: tap an empty square to put the crossword cursor there, then tap rack tiles
 * to type them in, one after another (no dragging, no aiming at each square). Tap the square again to turn
 * the cursor; drag a tile or tap the rack's empty space to stop. Mouse users keep select-then-place.
 */
export function useTapTyping(keyboard: Keyboard, round: number | undefined, enabled: boolean, onFirstUse: () => void) {
  const [coarse] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
  const [onRound, setOnRound] = useState<number | undefined | null>(null)
  const told = useRef(false)
  const typing = coarse && enabled && keyboard.active && onRound === round

  const { clickCell, type, deactivate } = keyboard
  const start = useCallback((cell: { x: number; y: number }) => {
    clickCell(cell)
    setOnRound(round)
    if (!told.current) { told.current = true; onFirstUse() }
  }, [clickCell, round, onFirstUse])

  const stop = useCallback(() => {
    if (onRound === null) return
    setOnRound(null)
    deactivate()
  }, [onRound, deactivate])

  /** A tap on a rack tile: typed in at the cursor while tap-to-type is on (returns whether it was). */
  const tapTile = useCallback((letter: string) => {
    if (!typing) return false
    type(letter)
    return true
  }, [typing, type])

  return { available: coarse && enabled, typing, start, stop, tapTile }
}
