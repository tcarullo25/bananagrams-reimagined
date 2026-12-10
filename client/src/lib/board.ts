import type { PlacedTileDto, TileDto } from './contracts'

/** What the player sees: their rack and their grid. */
export interface Board {
  rack: TileDto[]
  grid: PlacedTileDto[]
}

/** An action applied optimistically until the server acks or rejects it. */
export type BoardAction =
  | { kind: 'place'; tileId: number; x: number; y: number }
  | { kind: 'move'; tileId: number; x: number; y: number }
  | { kind: 'return'; tileId: number }
  | { kind: 'moveMany'; moves: { tileId: number; x: number; y: number }[] }
  | { kind: 'swap'; tileId: number }

export interface PendingAction {
  id: string
  action: BoardAction
}

export const emptyBoard: Board = { rack: [], grid: [] }

const occupied = (grid: PlacedTileDto[], x: number, y: number, except?: Set<number>) =>
  grid.some((t) => t.x === x && t.y === y && !except?.has(t.id))

/**
 * Applies an action to a board. Mirrors the server's rules closely enough to predict the
 * outcome; if the prediction is wrong the server rejects it and the pending action is dropped,
 * which rolls the view back to the server's state. Returns the board unchanged if the action
 * can't apply.
 */
export function applyAction(board: Board, action: BoardAction): Board {
  switch (action.kind) {
    case 'place': {
      const tile = board.rack.find((t) => t.id === action.tileId)
      if (!tile || occupied(board.grid, action.x, action.y)) return board
      return {
        rack: board.rack.filter((t) => t.id !== action.tileId),
        grid: [...board.grid, { ...tile, x: action.x, y: action.y }],
      }
    }
    case 'move': {
      const tile = board.grid.find((t) => t.id === action.tileId)
      if (!tile || occupied(board.grid, action.x, action.y, new Set([tile.id]))) return board
      return { ...board, grid: board.grid.map((t) => (t.id === tile.id ? { ...t, x: action.x, y: action.y } : t)) }
    }
    case 'return': {
      const tile = board.grid.find((t) => t.id === action.tileId)
      if (!tile) return board
      return {
        rack: [...board.rack, { id: tile.id, letter: tile.letter }],
        grid: board.grid.filter((t) => t.id !== tile.id),
      }
    }
    case 'moveMany': {
      const ids = new Set(action.moves.map((m) => m.tileId))
      const targets = new Set(action.moves.map((m) => `${m.x},${m.y}`))
      if (ids.size !== action.moves.length || targets.size !== action.moves.length) return board
      if (action.moves.some((m) => occupied(board.grid, m.x, m.y, ids))) return board
      const lookup = new Map<number, TileDto>([...board.rack, ...board.grid].map((t) => [t.id, { id: t.id, letter: t.letter }]))
      if (action.moves.some((m) => !lookup.has(m.tileId))) return board
      return {
        rack: board.rack.filter((t) => !ids.has(t.id)),
        grid: [
          ...board.grid.filter((t) => !ids.has(t.id)),
          ...action.moves.map((m) => ({ ...lookup.get(m.tileId)!, x: m.x, y: m.y })),
        ],
      }
    }
    case 'swap':
      // The 3 new tiles arrive from the server; optimistically just remove the swapped tile.
      return {
        rack: board.rack.filter((t) => t.id !== action.tileId),
        grid: board.grid.filter((t) => t.id !== action.tileId),
      }
  }
}

/** Server state plus every still-pending optimistic action, in order. */
export function displayedBoard(server: Board, pending: PendingAction[]): Board {
  return pending.reduce((b, p) => applyAction(b, p.action), server)
}

/** Orders rack tiles by a remembered local order (shuffle / alphabetize); new tiles go at the end. */
export function orderRack(rack: TileDto[], order: number[]): TileDto[] {
  const pos = new Map(order.map((id, i) => [id, i]))
  return [...rack].sort((a, b) => (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity))
}

/** The rack as shown: A→Z by default (new tiles slot into place), or a custom order after Shuffle. */
export function displayRack(rack: TileDto[], customOrder: number[] | null): TileDto[] {
  if (customOrder === null) return [...rack].sort((a, b) => a.letter.localeCompare(b.letter) || a.id - b.id)
  return orderRack(rack, customOrder)
}

export function shuffledOrder(rack: TileDto[], random: () => number = Math.random): number[] {
  const ids = rack.map((t) => t.id)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  return ids
}

export function alphabeticalOrder(rack: TileDto[]): number[] {
  return [...rack].sort((a, b) => a.letter.localeCompare(b.letter) || a.id - b.id).map((t) => t.id)
}

/** Maximal across/down runs of 2+ letters, for showing words on the results screen. */
export function extractWords(grid: PlacedTileDto[]): { text: string; cells: { x: number; y: number }[] }[] {
  const at = new Map(grid.map((t) => [`${t.x},${t.y}`, t]))
  const has = (x: number, y: number) => at.has(`${x},${y}`)
  const words: { text: string; cells: { x: number; y: number }[] }[] = []
  const sorted = [...grid].sort((a, b) => a.y - b.y || a.x - b.x)
  for (const t of sorted) {
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      if (has(t.x - dx, t.y - dy) || !has(t.x + dx, t.y + dy)) continue
      const cells = []
      let text = ''
      for (let x = t.x, y = t.y; has(x, y); x += dx, y += dy) {
        cells.push({ x, y })
        text += at.get(`${x},${y}`)!.letter
      }
      words.push({ text, cells })
    }
  }
  return words
}

/** The tiles of the word through a placed tile: the across word if it has one, else the down word. */
export function wordAt(grid: PlacedTileDto[], tileId: number): PlacedTileDto[] {
  const t = grid.find((g) => g.id === tileId)
  if (!t) return []
  const at = new Map(grid.map((g) => [`${g.x},${g.y}`, g]))
  const run = (dx: number, dy: number) => {
    let x = t.x, y = t.y
    while (at.has(`${x - dx},${y - dy}`)) { x -= dx; y -= dy }
    const cells: PlacedTileDto[] = []
    for (; at.has(`${x},${y}`); x += dx, y += dy) cells.push(at.get(`${x},${y}`)!)
    return cells
  }
  const across = run(1, 0)
  if (across.length >= 2) return across
  const down = run(0, 1)
  return down.length >= 2 ? down : [t]
}

/** Moves for shifting a group of grid tiles so that `anchor` lands on `to`. */
export function shiftMoves(tiles: PlacedTileDto[], anchor: PlacedTileDto, to: { x: number; y: number }) {
  const dx = to.x - anchor.x, dy = to.y - anchor.y
  return tiles.map((t) => ({ tileId: t.id, x: t.x + dx, y: t.y + dy }))
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Undo (phones): the most recently placed tile that is still on the grid, or null. `placed` lists tile ids
 * in the order they were placed this round; tiles since returned, swapped or moved back are skipped.
 */
export function lastPlaced(placed: readonly number[], grid: readonly PlacedTileDto[]): number | null {
  for (let i = placed.length - 1; i >= 0; i--) {
    if (grid.some((t) => t.id === placed[i])) return placed[i]
  }
  return null
}
