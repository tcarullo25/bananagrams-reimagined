import { describe, expect, it } from 'vitest'
import { rackTileSize } from './layout'

describe('rackTileSize', () => {
  it('fits seven tiles a row on a 390 px phone, never under 44 px', () => {
    expect(rackTileSize(390)).toBe(44)
    expect(7 * rackTileSize(390) + 6 * 6).toBeLessThanOrEqual(390 - 44)
    expect(rackTileSize(360)).toBe(44)
    expect(rackTileSize(1280)).toBe(46)
  })
})
