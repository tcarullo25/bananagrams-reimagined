import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Page } from '../components/Page'
import { ActionToken, Button, Rack, Tile, TileGrid } from '../design'

interface Step { title: string; text: string; show: () => React.ReactNode }

const row = (word: string, y = 0, x0 = 0) => [...word].map((letter, i) => ({ id: `${word}${i}${y}`, letter, x: x0 + i, y }))

// One idea per step, a sentence or two each. Matches the engine: DRAW needs an empty rack and a valid grid;
// DONE opens once the pool can't give everyone a tile.
const STEPS: Step[] = [
  {
    title: 'Use every tile',
    text: 'Everyone gets a rack of letters at the same time. Race to use them all in one connected crossword.',
    show: () => (
      <Rack className="w-[21rem] max-w-full" aria-hidden>
        {[...'TNRESAI'].map((c, i) => <Tile key={i} letter={c} size={34} settleOnMount />)}
      </Rack>
    ),
  },
  {
    title: 'Every line is a word',
    text: 'Each run of letters, across and down, must be a real word of 3+ letters (some rooms allow 2). All your tiles must connect.',
    // STAIN across, NEAT down from its N.
    show: () => <TileGrid tiles={[...row('STAIN'), ...row('E', 1, 4), ...row('A', 2, 4), ...row('T', 3, 4)]} width={300} height={220} maxCell={44} />,
  },
  {
    title: 'Place tiles',
    text: 'Drag a tile to a square, or tap the tile, then the square. Then just keep tapping tiles: they follow on, spelling the word. Tap a letter on the grid to spell a crossing word from it.',
    // Tap-to-type: two tiles typed in, the cursor waiting on the next square.
    show: () => (
      <div className="flex items-center gap-1">
        {[...'CA'].map((c) => <Tile key={c} letter={c} size={44} settleOnMount />)}
        <span className="relative ml-0.5 h-11 w-11 rounded-lg border-[3px] border-action shadow-[0_0_14px_rgba(255,182,39,0.65)]">
          <span className="absolute -right-3.5 top-3 text-sm font-black text-action">{'▶\uFE0E'}</span>
        </span>
      </div>
    ),
  },
  {
    title: 'Fix mistakes',
    text: 'Move a placed tile the same way, or put it back on the rack. Press and hold a tile to grab its whole word. Undo takes back your last tile.',
    // A held word: every tile lifted together.
    show: () => (
      <div className="flex items-center gap-1">
        {[...'CAT'].map((c) => <Tile key={c} letter={c} size={44} state="selected" />)}
      </div>
    ),
  },
  {
    title: 'Rack empty? DRAW!',
    text: 'Once your rack is empty and your grid is valid, press DRAW! Everyone, you included, takes one more tile.',
    show: () => <ActionToken variant="draw" state="available" className="w-56" tabIndex={-1} />,
  },
  {
    title: 'Stuck? SWAP',
    text: 'Drop a tricky tile (hello, Q) on SWAP to trade it for three from the pool.',
    show: () => (
      <div className="flex items-center gap-4">
        <Tile letter="Q" size={52} />
        <span className="text-3xl">→</span>
        <div className="flex gap-1">{[...'EAT'].map((c) => <Tile key={c} letter={c} size={44} settleOnMount />)}</div>
      </div>
    ),
  },
  {
    title: 'Pool low? DONE!',
    text: "When the pool can't give everyone a tile, the first valid DONE! wins. A wrong DONE! freezes you for a bit. Solo: place every tile, then DONE!",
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
      <div key={step} className="my-6 flex min-h-48 items-center justify-center">{s.show()}</div>
      <p className="max-w-sm text-lg opacity-90">{s.text}</p>
      <div className="mt-8 flex gap-3">
        <Button variant="ghost" onClick={() => (step === 0 ? navigate('/') : setStep(step - 1))}>Back</Button>
        {step < STEPS.length - 1
          ? <Button variant="primary" onClick={() => setStep(step + 1)}>Next</Button>
          : <Link to="/" className="tp-button" data-variant="primary">Let's play</Link>}
      </div>
      {step === STEPS.length - 1 && <p className="mt-6 max-w-sm text-sm opacity-70">
        More ways to play: Teams, Co-op, Theme Race, and Party (every grid on a TV). On a computer, type at
        the cursor; ? shows every key.
      </p>}
    </Page>
  )
}
