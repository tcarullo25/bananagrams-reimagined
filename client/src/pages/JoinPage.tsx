import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Page, RoomOverlays, TextField } from '../components/Page'
import { Button } from '../design'
import { useGameRoom } from '../hooks/useGameRoom'
import { session } from '../lib/session'
import { DEFAULT_THEME } from '../lib/setupSettings'

const CODE_LETTERS = /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/

/** /join and /join/:code: pick a name, then join a room by code or create one. ?theme=1 creates a Theme Race room. */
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

  const themed = params.get('theme') === '1'
  const create = async () => {
    if (!nameOk) return
    setBusy(true)
    try {
      session.saveName(trimmed)
      const { code: newCode } = await room.createRoom('Classic', {
        minWordLength: 3, testTiles: params.get('testTiles'), theme: themed ? DEFAULT_THEME : null,
      })
      navigate(`/play/${newCode}`)
    } catch (err) {
      room.showToast((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Page>
      <h1 className="tp-display text-4xl">{themed ? 'Theme Race' : 'Play with friends'}</h1>
      <p className="mt-3 max-w-xs text-center opacity-80">Everyone on their own phone or computer. Up to 30 players.</p>

      <form onSubmit={join} className="mt-8 grid w-full max-w-xs gap-4">
        <TextField label="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="nickname"
          autoFocus={!session.name()}
          hint={!nameOk && <span className="text-sm opacity-70">Needed to join or create a room.</span>} />
        <TextField
          label="Room code"
          value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false}
          autoFocus={!!session.name() && !linkCode}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          placeholder="ABCD"
          inputClassName="w-full min-w-0 rounded-xl bg-tile px-4 py-3 text-center font-tile text-3xl font-black tracking-[0.4em] text-ink uppercase outline-none ring-action placeholder:text-ink/25 focus:ring-4"
          hint={code.length === 4 && !codeOk && <span className="text-sm font-semibold text-action">Codes use only consonants (no vowels or Y).</span>}
        />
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
        {busy ? '…' : themed ? 'Create a Theme Race room' : 'Create a room'}
      </Button>
      <Button variant="ghost" onClick={() => navigate('/?play=friends')} className="mt-3">Back</Button>
      <RoomOverlays room={room} />
    </Page>
  )
}
