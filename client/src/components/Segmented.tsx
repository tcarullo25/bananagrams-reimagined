/** A segmented control (radio group): one option picked, the picked one is a raised tile. */
export function Segmented<T extends string>({ label, options, value, onChange, className, itemClassName = 'py-2 text-sm' }: {
  label: string
  options: readonly (readonly [T, React.ReactNode])[]
  value: T
  onChange: (v: T) => void
  className?: string
  itemClassName?: string
}) {
  return (
    <div className={`grid gap-1 rounded-xl bg-black/25 p-1 ${className ?? ''}`} role="radiogroup" aria-label={label}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`rounded-lg font-bold ${itemClassName} ${value === v ? 'bg-tile text-ink' : ''}`}>
          {text}
        </button>
      ))}
    </div>
  )
}
