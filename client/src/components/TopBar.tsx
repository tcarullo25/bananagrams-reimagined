import { useEffect, useState } from 'react'
import { Icon } from '../design'
import { formatClock } from '../lib/board'
import { MusicButton } from './MusicButton'

interface Props {
  poolCount: number
  startedAtUtc: string | null
  clockOffsetMs: number
  frozenSeconds: number | null
  /** Co-op: count down to this instead of counting up. */
  endsAtUtc?: string | null
  onQuit: () => void
  /** Show the music on/off button (this screen plays music). */
  showMusic?: boolean
}

/** Sits directly on the table: quit, pool and clock, with icons instead of uppercase labels. */
export function TopBar({ poolCount, startedAtUtc, clockOffsetMs, frozenSeconds, endsAtUtc, onQuit, showMusic }: Props) {
  return (
    <div className="flex items-center gap-3 px-2 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1">
      <button type="button" onClick={onQuit} aria-label="Quit to home"
        className="flex h-11 w-11 items-center justify-center rounded-full active:bg-black/20">
        <Icon name="close" />
      </button>
      <Stat icon="pool" title="Pool" testId="stat-pool" value={String(poolCount)} />
      <div className="ml-auto" />
      {showMusic && <MusicButton />}
      <Stat icon="clock" title="Time" testId="stat-time"
        value={frozenSeconds != null ? formatClock(frozenSeconds) : <Clock startedAtUtc={startedAtUtc} offset={clockOffsetMs} endsAtUtc={endsAtUtc} />} />
    </div>
  )
}

function Stat({ icon, title, testId, value }: { icon: 'pool' | 'clock'; title: string; testId: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 pr-2">
      <Icon name={icon} title={title} />
      <span className="text-xl font-bold tabular-nums" data-testid={testId}>{value}</span>
    </div>
  )
}

export function Clock({ startedAtUtc, offset, endsAtUtc }: { startedAtUtc: string | null; offset: number; endsAtUtc?: string | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])
  if (endsAtUtc) {
    const left = (Date.parse(endsAtUtc) - (now + offset)) / 1000
    return <span className={left <= 30 ? 'text-action' : ''}>{formatClock(left)}</span>
  }
  if (!startedAtUtc) return <>0:00</>
  return <>{formatClock((now + offset - Date.parse(startedAtUtc)) / 1000)}</>
}
