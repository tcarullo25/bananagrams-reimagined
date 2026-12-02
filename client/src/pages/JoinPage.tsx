import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ConnectionBanner } from '../components/ConnectionBanner'
import { Toast } from '../components/Toast'
import { Button, TableSurface } from '../design'
import { useGameRoom } from '../hooks/useGameRoom'
import { session } from '../lib/session'

const CODE_LETTERS = /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/

/** /join and /join/:code: pick a name, then join a room by code or create one. */
export function JoinPage() {
  const navigate = useNavigate()
  const { code: linkCode } = useParams()
  const [params] = useSearchParams()
  const room = useGameRoom()
  const [name, setName] = useState(() => session.name() ?? '')
  const [code, setCode] = useState(() => (linkCode ?? '').toUpperCase())
  const [busy, setBusy] = useState(false)
  const [watch, setWatch] = useState(false)

  const trimmed = name.trim()
  const nameOk = trimmed.length >= 1 && trimmed.length <= 16
  const codeOk = CODE_LETTERS.test(code)

  const join = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!nameOk || !codeOk) return
    session.saveName(trimmed)
    session.setWatching(code, watch)
    navigate(`/play/${code}`)
  }

  const create = async () => {
    if (!nameOk) return
    setBusy(true)
    try {
      session.saveName(trimmed)
      const { code: newCode } = await room.createRoom('Classic', { minWordLength: 3, testTiles: params.get('testTiles') })
      navigate(`/play/${newCode}`)
    } catch (err) {
      room.showToast((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <TableSurface className="min-h-dvh flex flex-col items-center justify-center-safe p-6">
      <h1 className="tp-display text-4xl">Play with friends</h1>
      <p className="mt-3 max-w-xs text-center opacity-80">Everyone on their own phone or computer. Up to 8 players.</p>

      <form onSubmit={join} className="mt-8 grid w-full max-w-xs gap-4">
        <label className="grid gap-1.5">
          <span className="font-semibold">Your name</span>
          <input
            value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="nickname"
            autoFocus={!session.name()}
            className="w-full min-w-0 rounded-xl bg-tile px-4 py-3 text-lg font-semibold text-ink outline-none ring-action focus:ring-4"
          />
        </label>
        <label className="grid gap-1.5">
          <span className="font-semibold">Room code</span>
          <input
            value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false}
            autoFocus={!!session.name() && !linkCode}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
            placeholder="ABCD"
            className="w-full min-w-0 rounded-xl bg-tile px-4 py-3 text-center font-tile text-3xl font-black tracking-[0.4em] text-ink uppercase outline-none ring-action placeholder:text-ink/25 focus:ring-4"
          />
          {code.length === 4 && !codeOk && <span className="text-sm font-semibold text-action">Codes use only consonants (no vowels or Y).</span>}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={watch} onChange={(e) => setWatch(e.target.checked)} className="h-5 w-5 accent-action" />
          Just watch (see every grid, like the TV)
        </label>
        <Button type="submit" variant="primary" size="lg" disabled={!nameOk || !codeOk}>Join</Button>
      </form>

      <div className="my-6 flex w-full max-w-xs items-center gap-3 text-sm opacity-70">
        <span className="h-px flex-1 bg-current opacity-40" />or<span className="h-px flex-1 bg-current opacity-40" />
      </div>
      <Button size="lg" onClick={create} disabled={!nameOk || busy || !room.ready} className="w-full max-w-xs">
        {busy ? '…' : 'Create a room'}
      </Button>
      <Button variant="ghost" onClick={() => navigate('/')} className="mt-3">Back</Button>
      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} />
    </TableSurface>
  )
}
