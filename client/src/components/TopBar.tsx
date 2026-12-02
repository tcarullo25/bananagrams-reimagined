import { useEffect, useState } from 'react'
import { formatClock } from '../lib/board'

interface Props {
  poolCount: number
  startedAtUtc: string | null
  clockOffsetMs: number
  frozenSeconds: number | null
  onQuit: () => void
}

export function TopBar({ poolCount, startedAtUtc, clockOffsetMs, frozenSeconds, onQuit }: Props) {
  return (
    <div className="flex items-center gap-3 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 bg-stone-950 border-b border-stone-700">
      <button type="button" onClick={onQuit} aria-label="Quit to home" className="rounded-md px-2 py-1 text-stone-300 active:bg-stone-800">✕</button>
      <Stat label="Pool" value={String(poolCount)} />
      <div className="ml-auto" />
      <Stat label="Time" value={frozenSeconds != null ? formatClock(frozenSeconds) : <Clock startedAtUtc={startedAtUtc} offset={clockOffsetMs} />} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-xs uppercase tracking-wider text-stone-400">{label}</span>
      <span className="text-xl font-bold tabular-nums" data-testid={`stat-${label.toLowerCase()}`}>{value}</span>
    </div>
  )
}

function Clock({ startedAtUtc, offset }: { startedAtUtc: string | null; offset: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])
  if (!startedAtUtc) return <>0:00</>
  return <>{formatClock((now + offset - Date.parse(startedAtUtc)) / 1000)}</>
}
