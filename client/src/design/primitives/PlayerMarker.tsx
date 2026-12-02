import { player, type PlayerShape } from '../tokens'

const shapes: Record<PlayerShape, React.ReactNode> = {
  circle: <circle cx="12" cy="12" r="8.5" />,
  square: <rect x="4" y="4" width="16" height="16" rx="2" />,
  triangle: <path d="M12 3.5 21 19.5H3z" strokeLinejoin="round" />,
  diamond: <path d="M12 2.5 21.5 12 12 21.5 2.5 12z" strokeLinejoin="round" />,
  hexagon: <path d="M7.25 3.8h9.5L21.5 12l-4.75 8.2h-9.5L2.5 12z" strokeLinejoin="round" />,
  plus: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" strokeLinejoin="round" />,
  star: <path d="m12 2.5 2.8 6.1 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.7-.7z" strokeLinejoin="round" />,
  ring: <circle cx="12" cy="12" r="7" fill="none" strokeWidth="4.5" />,
}

/**
 * A player's shape. Color is never the only cue, so every player has a shape too.
 * `tone="onColor"`: ivory shape, for use on the player's own felt (TV panel).
 * `tone="onTable"`: the shape in the player's color with an ivory outline, for the shared table.
 */
export function PlayerMarker({ seat, size = 24, tone = 'onTable', title }: {
  seat: number
  size?: number
  tone?: 'onColor' | 'onTable'
  title?: string
}) {
  const p = player(seat)
  const fill = tone === 'onColor' ? 'var(--tp-tile)' : p.hex
  const stroke = tone === 'onColor' ? 'var(--tp-tile)' : 'var(--tp-tile)'
  return (
    <svg
      className="tp-marker"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={p.shape === 'ring' ? 'none' : fill}
      stroke={p.shape === 'ring' ? fill : stroke}
      strokeWidth={p.shape === 'ring' ? 4.5 : tone === 'onColor' ? 0 : 1.5}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {shapes[p.shape]}
    </svg>
  )
}
