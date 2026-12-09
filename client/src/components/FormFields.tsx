/** Setup-form fields shared by the settings form and the theme picker. */

/** Choice chips: ivory when picked (like a tile), a dark patch of felt otherwise. */
export const chip = (on: boolean) =>
  `rounded-lg py-2 font-bold disabled:cursor-default ${on ? 'bg-tile text-ink shadow-[0_3px_0_var(--color-tile-edge)]' : 'bg-black/25'}`

const GRID_COLS = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4']

/** A row of choice chips (one picked), with an optional note underneath. */
export function Choices<T extends string | number | boolean>({ legend, options, picked, onPick, cols, readOnly, note }: {
  legend: string
  options: { value: T; label: string; ariaLabel?: string }[]
  picked: T
  onPick: (v: T) => void
  cols: number
  readOnly?: boolean
  note?: React.ReactNode
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{legend}</legend>
      <div className={`mt-2 grid gap-2 ${GRID_COLS[cols]}`}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" disabled={readOnly} aria-pressed={picked === o.value} aria-label={o.ariaLabel}
            onClick={() => onPick(o.value)} className={chip(picked === o.value)}>
            {o.label}
          </button>
        ))}
      </div>
      {note && <p className="mt-1.5 text-xs opacity-70">{note}</p>}
    </fieldset>
  )
}

/** A labelled slider with its current value shown on the right. */
export function RangeField({ label, ariaLabel, testId, shown, min, max, step, value, onChange, readOnly, children }: {
  label: string
  ariaLabel: string
  testId: string
  shown: React.ReactNode
  min: number
  max: number
  step?: number
  value: number
  onChange: (n: number) => void
  readOnly?: boolean
  children?: React.ReactNode
}) {
  return (
    <label>
      <span className="flex justify-between font-semibold">
        {label} <span className="tabular-nums text-action" data-testid={testId}>{shown}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={ariaLabel} disabled={readOnly}
        onChange={(e) => onChange(Number(e.target.value))} className="mt-2 w-full accent-action" />
      {children}
    </label>
  )
}
