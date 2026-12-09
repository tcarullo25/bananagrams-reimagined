import { describe, expect, it } from 'vitest'
import { rejectionMessage } from './messages'

const rej = (invalidWords: string[], isConnected: boolean | null = true) =>
  ({ clientActionId: 'a', reasonCode: 'InvalidGrid', invalidWords, isConnected })

describe('rejectionMessage', () => {
  it('names the theme when a grid is short of theme words', () => {
    const short = { clientActionId: 'a', reasonCode: 'ThemeWordsShort', invalidWords: [], isConnected: true }
    expect(rejectionMessage(short, 3, 'Holidays')).toBe('Needs more Holidays words first.')
    expect(rejectionMessage(short)).toBe('Needs more theme words first.')
  })
  it('names a single bad word', () => expect(rejectionMessage(rej(['ZOOT']))).toBe("ZOOT isn't a word."))
  it('explains too-short words under a 3-letter minimum', () =>
    expect(rejectionMessage(rej(['AT', 'TO']), 3)).toBe('Words need 3+ letters: AT, TO.'))
  it('prefers real misspellings over length when both happen', () =>
    expect(rejectionMessage(rej(['AT', 'ZOOT']), 3)).toBe('Not words: AT, ZOOT.'))
  it('explains a disconnected grid', () => expect(rejectionMessage(rej([], false))).toBe('All your tiles need to connect.'))
})
