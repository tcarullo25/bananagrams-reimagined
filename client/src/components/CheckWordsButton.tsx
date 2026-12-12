import { Icon } from '../design'

/**
 * "Check" in the grid's bottom-left corner (the zoom buttons hold the right): checks the grid's words now
 * instead of waiting for DRAW!/DONE!. Pointer-downs stop here so they never pan the grid.
 */
export function CheckWordsButton({ disabled, onCheck }: { disabled: boolean; onCheck: () => void }) {
  return (
    <button type="button" aria-label="Check words" title="Check words" disabled={disabled} onClick={onCheck}
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute bottom-2 left-2 z-20 flex h-11 items-center gap-1.5 rounded-full bg-black/35 pr-4 pl-3 font-bold text-tile active:bg-black/55 disabled:opacity-40">
      <Icon name="check" size={22} /> Check
    </button>
  )
}
