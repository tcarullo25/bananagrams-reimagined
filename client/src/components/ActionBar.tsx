interface Props {
  poolCount: number
  /** DRAW! while the pool can give everyone a tile, otherwise DONE! (DESIGN.md §3.4). */
  primary: 'DRAW!' | 'DONE!'
  ready: boolean
  checking: boolean
  onSwapTap: () => void
  onPrimary: () => void
}

/** SWAP doubles as a drop zone; the primary button glows once the rack is empty. */
export function ActionBar({ poolCount, primary, ready, checking, onSwapTap, onPrimary }: Props) {
  const isDraw = primary === 'DRAW!'
  return (
    <div className="flex gap-2 px-3 py-2 bg-stone-900 border-t border-stone-700">
      <button
        type="button"
        data-drop="swap"
        onClick={onSwapTap}
        disabled={poolCount < 3}
        className="flex-1 rounded-xl border-2 border-dashed border-sky-400/70 bg-sky-950/40 py-3 font-black tracking-wide text-sky-200 active:bg-sky-900 disabled:opacity-40"
      >
        SWAP <span className="block text-xs font-medium text-sky-300/80">drop a tile here · 1 for 3</span>
      </button>
      <button
        type="button"
        onClick={onPrimary}
        disabled={!ready || checking}
        className={[
          'flex-1 rounded-xl py-3 text-xl font-black tracking-wide transition',
          ready
            ? (isDraw ? 'bg-amber-400 text-stone-950 shadow-[0_0_24px_rgba(251,191,36,0.6)]' : 'bg-emerald-500 text-emerald-950 shadow-[0_0_24px_rgba(16,185,129,0.6)]')
              + ' animate-pulse motion-reduce:animate-none'
            : 'bg-stone-700 text-stone-400',
          'disabled:cursor-not-allowed',
        ].join(' ')}
      >
        {checking ? 'Checking…' : primary}
      </button>
    </div>
  )
}
