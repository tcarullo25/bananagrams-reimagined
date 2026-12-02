import { describe, expect, it } from 'vitest'
import { rejectionMessage } from './messages'

const rej = (invalidWords: string[], isConnected: boolean | null = true) =>
  ({ clientActionId: 'a', reasonCode: 'InvalidGrid', invalidWords, isConnected })

describe('rejectionMessage', () => {
  it('names a single bad word', () => expect(rejectionMessage(rej(['ZOOT']))).toBe("ZOOT isn't a word."))
  it('explains too-short words under a 3-letter minimum', () =>
    expect(rejectionMessage(rej(['AT', 'TO']), 3)).toBe('Words need 3+ letters: AT, TO.'))
  it('prefers real misspellings over length when both happen', () =>
    expect(rejectionMessage(rej(['AT', 'ZOOT']), 3)).toBe('Not words: AT, ZOOT.'))
  it('explains a disconnected grid', () => expect(rejectionMessage(rej([], false))).toBe('All your tiles need to connect.'))
})
