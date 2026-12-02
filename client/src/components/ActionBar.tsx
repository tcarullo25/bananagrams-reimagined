interface Props {
  poolCount: number
  rackEmpty: boolean
  checkingDone: boolean
  onSwapTap: () => void
  onDone: () => void
}

/** SWAP doubles as a drop zone; DONE! glows once the rack is empty. */
export function ActionBar({ poolCount, rackEmpty, checkingDone, onSwapTap, onDone }: Props) {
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
        onClick={onDone}
        disabled={!rackEmpty || checkingDone}
        className={[
          'flex-1 rounded-xl py-3 text-xl font-black tracking-wide transition',
          rackEmpty ? 'bg-emerald-500 text-emerald-950 shadow-[0_0_24px_rgba(16,185,129,0.6)] animate-pulse motion-reduce:animate-none' : 'bg-stone-700 text-stone-400',
          'disabled:cursor-not-allowed',
        ].join(' ')}
      >
        {checkingDone ? 'Checking…' : 'DONE!'}
      </button>
    </div>
  )
}
