import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { ConnectionBanner } from '../components/ConnectionBanner'
import { Toast } from '../components/Toast'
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

  const trimmed = name.trim()
  const nameOk = trimmed.length >= 1 && trimmed.length <= 16
  const codeOk = CODE_LETTERS.test(code)

  const join = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!nameOk || !codeOk) return
    session.saveName(trimmed)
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
    <main className="min-h-dvh bg-stone-950 text-stone-100 flex flex-col items-center justify-center p-6">
      <h1 className="text-4xl font-black text-amber-300">Play with friends</h1>
      <p className="mt-2 max-w-xs text-center text-stone-400">Everyone on their own phone or computer. Up to 8 players.</p>

      <form onSubmit={join} className="mt-8 grid w-full max-w-xs gap-4">
        <label className="grid gap-1.5">
          <span className="font-semibold">Your name</span>
          <input
            value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="nickname"
            autoFocus={!session.name()}
            className="w-full min-w-0 rounded-xl bg-stone-800 px-4 py-3 text-lg font-semibold outline-none ring-amber-400 focus:ring-2"
          />
        </label>
        <label className="grid gap-1.5">
          <span className="font-semibold">Room code</span>
          <input
            value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false}
            autoFocus={!!session.name() && !linkCode}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
            placeholder="ABCD"
            className="w-full min-w-0 rounded-xl bg-stone-800 px-4 py-3 text-center font-mono text-3xl font-black tracking-[0.4em] uppercase outline-none ring-amber-400 placeholder:text-stone-600 focus:ring-2"
          />
          {code.length === 4 && !codeOk && <span className="text-sm text-rose-300">Codes use only consonants (no vowels or Y).</span>}
        </label>
        <button type="submit" disabled={!nameOk || !codeOk}
          className="rounded-2xl bg-amber-400 py-4 text-xl font-black text-stone-950 active:bg-amber-300 disabled:opacity-40">
          Join
        </button>
      </form>

      <div className="my-6 flex w-full max-w-xs items-center gap-3 text-sm text-stone-500">
        <span className="h-px flex-1 bg-stone-700" />or<span className="h-px flex-1 bg-stone-700" />
      </div>
      <button type="button" onClick={create} disabled={!nameOk || busy || !room.ready}
        className="w-full max-w-xs rounded-2xl bg-sky-400 py-4 text-xl font-black text-stone-950 active:bg-sky-300 disabled:opacity-40">
        {busy ? '…' : 'Create a room'}
      </button>
      <button type="button" onClick={() => navigate('/')} className="mt-4 text-stone-400">Back</button>
      <ConnectionBanner status={room.status} />
      <Toast toast={room.toast} onClear={room.clearToast} />
    </main>
  )
}
