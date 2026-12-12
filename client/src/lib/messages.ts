import type { WordCheck } from './assist'
import type { ActionRejectedDto, PingKind } from './contracts'

/** Short, friendly toast text for a rejected action. */
/** @param themeName Theme Race: the round's theme, for "Needs more Holidays words". */
export function rejectionMessage(r: ActionRejectedDto, minWordLength = 2, themeName?: string): string {
  switch (r.reasonCode) {
    case 'InvalidGrid': {
      const short = r.invalidWords.filter((w) => w.length < minWordLength)
      const bad = r.invalidWords.filter((w) => w.length >= minWordLength)
      if (short.length > 0 && bad.length === 0) return `Words need ${minWordLength}+ letters: ${short.join(', ')}.`
      if (r.invalidWords.length === 1) return `${r.invalidWords[0]} isn't a word.`
      if (r.invalidWords.length > 1) return `Not words: ${r.invalidWords.join(', ')}.`
      if (r.isConnected === false) return 'All your tiles need to connect.'
      return 'Your grid needs at least one word.'
    }
    case 'RackNotEmpty': return 'Place all your tiles first.'
    case 'CellOccupied': return 'That spot is taken.'
    case 'GridTooLarge': return "Your grid can't grow past 40×40."
    case 'PoolTooSmall': return 'Not enough tiles left in the pool.'
    case 'Frozen': return "You're frozen for a moment."
    case 'GridUnchanged': return 'Change your grid before trying again.'
    case 'DoneNotAvailable': return 'The pool still has tiles. Keep drawing!'
    case 'WrongPhase': return "The round isn't running."
    case 'ThemeWordsShort': return `Needs more ${themeName ?? 'theme'} words first.`
    case 'NotSupportedInMode': return "That isn't part of this mode."
    case 'NotActive': return "You're out of this round."
    case 'TileNotInRack':
    case 'TileNotOnGrid': return 'That tile moved. Try again.'
    default: return "That move didn't work."
  }
}

// ---- Toasts for things other players do ---------------------------------------------------------

const PING_TEXT: Record<PingKind, string> = {
  NeedVowel: 'needs a vowel!',
  NeedConsonant: 'needs a consonant!',
  Stuck: 'is stuck!',
  LookHere: 'says look here!',
}

/** "Maya needs a vowel!" */
export const pingMessage = (fromName: string, kind: PingKind) => `${fromName} ${PING_TEXT[kind]}`

/** Your own DRAW, or someone else's (Party phones are told to look at the TV). */
export const drawMessage = (byMe: boolean, who: string, partyPlayer: boolean) =>
  byMe ? 'DRAW! Everyone +1' : `${who} DRAW! Everyone +1.${partyPlayer ? ' Look at the TV!' : ''}`

/** An invalid DONE froze you (with the bad words), or froze someone else. */
export const frozenMessage = (byMe: boolean, who: string, invalidWords: string[]) =>
  byMe ? `Not quite${invalidWords.length ? ` (${invalidWords.join(', ')})` : ''}. Frozen!` : `${who} froze: invalid DONE`

/** The Check button's answer, worded like a refused DONE!: bad words first, then loose tiles, or the all-clear. */
export function wordCheckMessage(c: WordCheck, tileCount: number, minWordLength = 2): { text: string; ok: boolean } {
  const words = [...new Set(c.badWords)]
  const short = words.filter((w) => w.length < minWordLength)
  const bad = words.filter((w) => w.length >= minWordLength)
  if (tileCount === 0) return { text: 'Place some tiles to check.', ok: false }
  if (bad.length === 1) return { text: `${bad[0]} isn't a word.`, ok: false }
  if (bad.length > 1) return { text: `Not words: ${bad.join(', ')}.`, ok: false }
  if (short.length > 0) return { text: `Words need ${minWordLength}+ letters: ${short.join(', ')}.`, ok: false }
  if (!c.connected) return { text: 'Words look good, but all your tiles need to connect.', ok: false }
  if (tileCount < 2) return { text: 'Your grid needs at least one word.', ok: false }
  return { text: 'All words look good!', ok: true }
}
