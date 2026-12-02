import type { GridTile } from '../../design'

type Placement = [word: string, x: number, y: number, dir: 'across' | 'down']

/** Builds a grid from crossword placements; shared letters are merged. */
export function gridOf(placements: Placement[], word: GridTile['word'] = null): GridTile[] {
  const cells = new Map<string, GridTile>()
  for (const [w, x0, y0, dir] of placements) {
    ;[...w].forEach((letter, i) => {
      const x = dir === 'across' ? x0 + i : x0
      const y = dir === 'down' ? y0 + i : y0
      cells.set(`${x},${y}`, { id: `${x},${y}`, x, y, letter, word })
    })
  }
  return [...cells.values()]
}

export const phoneGrid = gridOf([
  ['JIGSAW', 0, 0, 'across'],
  ['JOB', 0, 0, 'down'],
  ['WREN', 5, 0, 'down'],
  ['OPEN', 2, 3, 'across'],
], 'valid')

export const phoneRack = ['R', 'E', 'Q', 'U', 'I', 'T', 'N', 'A', 'L']

export interface SamplePlayer {
  name: string
  seat: number
  tilesLeft: number
  grid: GridTile[]
  vip?: boolean
  frozen?: string
  spotlight?: boolean
}

export const tvPlayers: SamplePlayer[] = [
  {
    name: 'Maya', seat: 0, tilesLeft: 4, vip: true, spotlight: true,
    grid: gridOf([['JUMPER', 0, 0, 'across'], ['JAZZ', 0, 0, 'down'], ['PLOT', 3, 0, 'down'], ['ZEST', 0, 3, 'across'], ['REACH', 5, 0, 'down']]),
  },
  {
    name: 'Leo', seat: 1, tilesLeft: 9,
    grid: gridOf([['QUIZZED', 0, 0, 'across'], ['QUOTA', 0, 0, 'down'], ['DOVE', 6, 0, 'down'], ['AXE', 0, 4, 'across']]),
  },
  {
    name: 'Priya', seat: 2, tilesLeft: 6,
    grid: gridOf([['BRIGHT', 0, 0, 'across'], ['BEAK', 0, 0, 'down'], ['GLOW', 3, 0, 'down'], ['KNOW', 0, 3, 'across'], ['TIDE', 5, 0, 'down']]),
  },
  {
    name: 'Sam', seat: 3, tilesLeft: 11, frozen: 'Frozen 0:08',
    grid: gridOf([['FLOAT', 0, 0, 'across'], ['FERN', 0, 0, 'down'], ['TOAD', 4, 0, 'down']]),
  },
  {
    name: 'Ines', seat: 4, tilesLeft: 7,
    grid: gridOf([['VELVET', 0, 0, 'across'], ['VOICE', 0, 0, 'down'], ['TAXI', 5, 0, 'down'], ['EMBER', 0, 4, 'across']]),
  },
  {
    name: 'Dev', seat: 5, tilesLeft: 13,
    grid: gridOf([['PIXEL', 0, 0, 'across'], ['PRISM', 0, 0, 'down'], ['LAMP', 4, 0, 'down'], ['MOP', 0, 4, 'across']]),
  },
]

/** A static stand-in for the QR code (the feature code renders the real one). Deterministic. */
export function sampleQrModules(n = 25, seed = 7): boolean[][] {
  let s = seed
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const m = Array.from({ length: n }, () => Array.from({ length: n }, () => rnd() > 0.52))
  const finder = (ox: number, oy: number) => {
    for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) {
      const X = ox + x, Y = oy + y
      if (X < 0 || Y < 0 || X >= n || Y >= n) continue
      const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3))
      m[Y][X] = x >= 0 && y >= 0 && x < 7 && y < 7 && ring !== 2
    }
  }
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7)
  return m
}
