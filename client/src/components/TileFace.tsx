import { memo } from 'react'

interface Props {
  letter: string
  size: number
  selected?: boolean
  ghost?: boolean
  dimmed?: boolean
  highlight?: boolean
}

/** One letter tile. Letters are at least 20px for readability (DESIGN.md §11). */
export const TileFace = memo(function TileFace({ letter, size, selected, ghost, dimmed, highlight }: Props) {
  return (
    <div
      className={[
        'flex items-center justify-center rounded-lg font-black leading-none select-none',
        'border-b-4 transition-[transform,opacity] duration-100',
        highlight ? 'bg-emerald-200 border-emerald-500 text-emerald-950' : 'bg-amber-100 border-amber-400 text-stone-900',
        selected ? 'ring-4 ring-sky-400 -translate-y-1' : '',
        ghost ? 'shadow-2xl scale-110 opacity-95' : 'shadow-md',
        dimmed ? 'opacity-30' : '',
      ].join(' ')}
      style={{ width: size, height: size, fontSize: Math.max(20, size * 0.55) }}
      aria-hidden
    >
      {letter}
    </div>
  )
})
