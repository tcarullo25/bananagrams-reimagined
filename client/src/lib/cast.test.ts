import { describe, expect, it } from 'vitest'
import { roomFromHostQuery, tvUrl } from './cast'

describe('cast to TV', () => {
  it('points the TV at /host with the room code', () => {
    expect(tvUrl('https://tileparty.fly.dev', 'BRVL')).toBe('https://tileparty.fly.dev/host?room=BRVL')
  })
  it('reads only a four-letter code back', () => {
    expect(roomFromHostQuery('brvl')).toBe('BRVL')
    expect(roomFromHostQuery(null)).toBeNull()
    expect(roomFromHostQuery('BR')).toBeNull()
    expect(roomFromHostQuery('BRVL1')).toBeNull()
  })
})
