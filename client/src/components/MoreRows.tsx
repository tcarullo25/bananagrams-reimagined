/** "+ 20 more" under a list a big group cut short (results, scoreboards; see `shortList`). */
export function MoreRows({ more }: { more: number }) {
  return more > 0 ? <p className="mt-[0.3em] text-center opacity-70" data-testid="more-rows">+ {more} more</p> : null
}
