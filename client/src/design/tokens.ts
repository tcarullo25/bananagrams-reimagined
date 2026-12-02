/**
 * Design tokens. DESIGN-SYSTEM.md is the spec; `design.css` mirrors the colors as CSS variables
 * (`--tp-*`) and Tailwind theme tokens. `tokens.test.ts` keeps the two in sync.
 */

/** The seven named colors. Everything else is a player color or transparent light/shadow. */
export const color = {
  /** Bottle-green baize: the play surface. */
  table: '#0E4D3B',
  /** Walnut: rack tray, quiet token edges. */
  tray: '#6B4226',
  /** Ivory bakelite: tile body, and chalk text on the table. */
  tile: '#F4E7C8',
  /** Butterscotch: the visible thickness of a tile. */
  tileEdge: '#C08A45',
  /** Letterpress brown-black: letters and text on light surfaces. */
  ink: '#24170E',
  /** Marigold: the one action color (available DRAW!/DONE!, selection, focus). */
  action: '#FFB627',
  /** Brick: errors and invalid words, always with a glyph or dashed line. */
  alert: '#A8341F',
} as const

export type PlayerShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon' | 'plus' | 'star' | 'ring'

export interface PlayerColor {
  name: string
  /** Felt patch color; ivory text on it is ≥ 3.8:1 (used at ≥ 32px bold). */
  hex: string
  shape: PlayerShape
}

/** Eight player colors, ordered so the first four are far apart. Index = seat. */
export const players: readonly PlayerColor[] = [
  { name: 'Tomato', hex: '#B23A24', shape: 'circle' },
  { name: 'Petrol', hex: '#146478', shape: 'square' },
  { name: 'Mustard', hex: '#8F6B0C', shape: 'triangle' },
  { name: 'Raspberry', hex: '#A8285C', shape: 'diamond' },
  { name: 'Moss', hex: '#4F7320', shape: 'hexagon' },
  { name: 'Cobalt', hex: '#2B58B0', shape: 'plus' },
  { name: 'Tangerine', hex: '#B85A14', shape: 'star' },
  { name: 'Cocoa', hex: '#6B4630', shape: 'ring' },
]

export const player = (seat: number): PlayerColor => players[((seat % players.length) + players.length) % players.length]

export const font = {
  /** Fraunces Black, SOFT 100: tiles, action-token imprints, room code, display headings. */
  tile: '"Tile Party Fraunces", "Fraunces", Georgia, serif',
  /** Atkinson Hyperlegible Next: all UI text. */
  ui: '"Tile Party Atkinson", "Atkinson Hyperlegible Next", "Atkinson Hyperlegible", "Segoe UI", sans-serif',
} as const

interface TypeStep { size: number; line: number; weight: number }
/** Type scale: phone and TV sizes in px. TV never goes below 32px. */
export const type = {
  meta: { phone: { size: 14, line: 1.3, weight: 600 }, tv: { size: 32, line: 1.2, weight: 700 } },
  body: { phone: { size: 16, line: 1.45, weight: 500 }, tv: { size: 36, line: 1.3, weight: 600 } },
  label: { phone: { size: 18, line: 1.2, weight: 700 }, tv: { size: 40, line: 1.1, weight: 700 } },
  title: { phone: { size: 24, line: 1.15, weight: 800 }, tv: { size: 56, line: 1.1, weight: 800 } },
  display: { phone: { size: 44, line: 1, weight: 900 }, tv: { size: 96, line: 1, weight: 900 } },
} as const satisfies Record<string, { phone: TypeStep; tv: TypeStep }>

/** Minimum letter size on any tile (DESIGN.md §11). */
export const MIN_TILE_LETTER = 20
/** Letter size for a tile of `size` px. */
export const tileLetterSize = (size: number) => Math.max(MIN_TILE_LETTER, Math.round(size * 0.58))
/** Tile thickness for a tile of `size` px. */
export const tileDepth = (size: number) => Math.max(2, Math.round(size * 0.07))
/** Tile corner radius for a tile of `size` px. */
export const tileRadius = (size: number) => Math.round(size * 0.16)

/** 4px base spacing. TV uses the same steps ×2. */
export const space = { 0: 0, 0.5: 2, 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32, 12: 48, 16: 64 } as const

/** Radii per element type (tiles scale with size: see `tileRadius`). */
export const radius = {
  token: 12,
  tray: 14,
  trayGroove: 8,
  trayButton: 8,
  panel: 22,
  toast: 2,
  dialog: 10,
} as const

/**
 * Tile cast shadows per state, expressed against the tile's depth `d`.
 * Rendered on a pseudo-element: only its transform/opacity animate.
 */
export const tileShadow = {
  resting: { y: 0, scale: 1, offset: 1, blur: 4, alpha: 0.38 },
  selected: { y: -0.12, scale: 1.04, offset: 3, blur: 12, alpha: 0.32 },
  lifted: { y: -0.18, scale: 1.08, offset: 6, blur: 22, alpha: 0.26 },
  pressed: { y: 0, scale: 1, offset: 0.5, blur: 2, alpha: 0.4 },
} as const

export const z = {
  table: 0,
  tile: 1,
  tileRaised: 2,
  chrome: 20,
  results: 50,
  dialog: 60,
  toast: 70,
  ghost: 80,
} as const

/** Grid cell size the existing GridSurface uses; the kit's mocks match it. */
export const CELL = 48
