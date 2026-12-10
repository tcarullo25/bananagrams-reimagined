/** Screen-size rules for the game screen (pure, unit tested). */

/**
 * Rack tiles are 46 px, or 44 px where that fits a seventh tile per row (a 390 px phone), so a 21-tile
 * rack takes three rows instead of four and the grid keeps more room. Never under 44 px: easy to tap.
 * 80 = tray and groove padding (44) plus six 6 px gaps.
 */
export function rackTileSize(screenWidth: number) {
  return Math.max(44, Math.min(46, Math.floor((screenWidth - 80) / 7)))
}
