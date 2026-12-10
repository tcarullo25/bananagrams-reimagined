import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Page } from '../components/Page'
import { ActionToken, Button, Rack, Tile, TileGrid } from '../design'

interface Step { title: string; text: string; show: () => React.ReactNode }

const row = (word: string, y = 0, x0 = 0) => [...word].map((letter, i) => ({ id: `${word}${i}${y}`, letter, x: x0 + i, y }))

const STEPS: Step[] = [
  {
    title: 'Everyone gets tiles',
    text: 'GO! Each player flips a rack of letter tiles. Everyone races at the same time.',
    // A rack, as in the game: jumbled letters waiting to become words.
    show: () => (
      <Rack className="w-[21rem] max-w-full" aria-hidden>
        {[...'TNRESAI'].map((c, i) => <Tile key={i} letter={c} size={34} settleOnMount />)}
      </Rack>
    ),
  },
  {
    title: 'Build your own crossword',
    text: 'Every run of letters across and down must be a real word (3+ letters, unless the room allows 2), all connected. Rearrange as much as you like.',
    // STAIN across, NEAT down from its N.
    show: () => <TileGrid tiles={[...row('STAIN'), ...row('E', 1, 4), ...row('A', 2, 4), ...row('T', 3, 4)]} width={300} height={220} maxCell={44} />,
  },
  {
    title: 'Drag, or just tap',
    text: 'Drag a tile onto the grid, or tap it and then a square. Quickest: tap an empty square, then tap tiles to type a word in. Undo takes the last one back.',
    // Tap-to-type: two tiles typed in, the cursor waiting on the next square.
    show: () => (
      <div className="flex items-center gap-1">
        {[...'CA'].map((c) => <Tile key={c} letter={c} size={44} settleOnMount />)}
        <span className="relative ml-0.5 h-11 w-11 rounded-lg border-[3px] border-action shadow-[0_0_14px_rgba(255,182,39,0.65)]">
          <span className="absolute -right-3.5 top-3 text-sm font-black text-action">▶</span>
        </span>
      </div>
    ),
  },
  {
    title: 'Rack empty? DRAW!',
    text: 'When your rack is empty and your grid is valid, press DRAW! Everyone, you included, takes one more tile.',
    show: () => <ActionToken variant="draw" state="available" className="w-56" tabIndex={-1} />,
  },
  {
    title: 'Stuck? SWAP',
    text: 'Trade a tricky tile (hello, Q) back to the pool for three new ones.',
    show: () => (
      <div className="flex items-center gap-4">
        <Tile letter="Q" size={52} />
        <span className="text-3xl">→</span>
        <div className="flex gap-1">{[...'EAT'].map((c) => <Tile key={c} letter={c} size={44} settleOnMount />)}</div>
      </div>
    ),
  },
  {
    title: 'Pool runs dry? DONE!',
    text: 'When there are fewer tiles left than players, the first person to empty their rack with a valid grid wins.',
    show: () => <ActionToken variant="done" state="available" className="w-56" tabIndex={-1} />,
  },
]

/** A short animated walk-through of the rules (DESIGN.md M6). */
export function HowToPlayPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const s = STEPS[step]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setStep((n) => Math.min(STEPS.length - 1, n + 1))
      if (e.key === 'ArrowLeft') setStep((n) => Math.max(0, n - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <Page className="text-center">
      <p className="text-sm opacity-70">How to play · {step + 1} of {STEPS.length}</p>
      <h1 className="tp-display mt-2 text-4xl" data-testid="how-title">{s.title}</h1>
      <div key={step} className="my-8 flex min-h-56 items-center justify-center">{s.show()}</div>
      <p className="max-w-sm text-lg opacity-90">{s.text}</p>
      <div className="mt-8 flex gap-3">
        <Button variant="ghost" onClick={() => (step === 0 ? navigate('/') : setStep(step - 1))}>Back</Button>
        {step < STEPS.length - 1
          ? <Button variant="primary" onClick={() => setStep(step + 1)}>Next</Button>
          : <Link to="/" className="tp-button" data-variant="primary">Let's play</Link>}
      </div>
      <p className="mt-6 max-w-sm text-sm opacity-70">
        Also: Teams share one grid per team, Co-op builds one grid together against the clock, Theme Race needs words on a theme, and Party mode puts everyone's grid on a TV.
      </p>
    </Page>
  )
}
