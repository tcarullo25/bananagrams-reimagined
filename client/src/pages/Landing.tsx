import { Link, useSearchParams } from 'react-router'
import { Page } from '../components/Page'
import { Button, Icon, Tile, type IconName } from '../design'

type Menu = 'solo' | 'friends'

interface Choice { to: string; icon: IconName; title: string; text: string }

const CHOICES: Record<Menu, { heading: string; choices: Choice[] }> = {
  solo: {
    heading: 'Play solo',
    choices: [
      { to: '/solo', icon: 'clock', title: 'Beat the clock', text: 'Use every tile in one crossword, fast.' },
      { to: '/solo?vs=cpu', icon: 'cpu', title: 'Race the CPU', text: 'Same pool, same rules, 1–3 computer players.' },
      { to: '/solo?vs=theme', icon: 'sparkle', title: 'Theme Race', text: 'Beat the CPU with words on a theme: Holidays, Spooky…' },
      { to: '/solo?vs=solitaire', icon: 'trophy', title: 'Solitaire', text: 'All 144 tiles, scored for the leaderboard.' },
    ],
  },
  friends: {
    heading: 'Play with friends',
    choices: [
      { to: '/join', icon: 'phone', title: 'Join or start a room', text: 'Everyone on their own phone. Up to 8 players.' },
      { to: '/host', icon: 'tv', title: 'Use this screen as the TV', text: 'Party mode: every grid on the big screen, phones join with a code. Open this on the TV or a laptop plugged into it.' },
      { to: '/join?theme=1', icon: 'sparkle', title: 'Theme Race', text: 'Pick a theme: Holidays, Spooky, Food… Grids need its words.' },
    ],
  },
}

/**
 * Home: two big choices (solo or with friends), each opening its short list of ways to play.
 * The open list lives in the URL (?play=solo), so the browser's Back button closes it.
 */
export function Landing() {
  const [params, setParams] = useSearchParams()
  const play = params.get('play')
  const menu: Menu | null = play === 'solo' || play === 'friends' ? play : null

  return (
    <Page>
      <div className="flex gap-2" aria-hidden>
        {'TILE'.split('').map((c, i) => (
          <Tile key={i} letter={c} size={56} style={{ rotate: `${[-6, 3, -2, 5][i]}deg` }} />
        ))}
      </div>
      <h1 className="tp-display mt-5 text-5xl">Tile Party</h1>

      {menu === null ? (
        <>
          <p className="mt-3 max-w-xs text-center opacity-80">
            Grab a rack of letters and race to build a crossword from every one.
          </p>
          <nav className="mt-10 grid w-full max-w-xs gap-3" aria-label="Play">
            <Button variant="primary" size="lg" onClick={() => setParams({ play: 'solo' })}>Play solo</Button>
            <Button size="lg" onClick={() => setParams({ play: 'friends' })}>Play with friends</Button>
          </nav>
        </>
      ) : (
        <>
          <h2 className="mt-6 text-xl font-bold">{CHOICES[menu].heading}</h2>
          <nav className="mt-4 grid w-full max-w-xs gap-3" aria-label={CHOICES[menu].heading}>
            {CHOICES[menu].choices.map((c, i) => <ChoiceLink key={c.to} choice={c} primary={i === 0} />)}
          </nav>
          <Button variant="ghost" className="mt-3" onClick={() => setParams({})}>Back</Button>
        </>
      )}

      <nav className="mt-8 flex flex-wrap justify-center whitespace-nowrap" aria-label="More">
        <Link to="/how-to-play" className="tp-button px-2.5" data-variant="ghost">How to play</Link>
        <Link to="/leaderboard" className="tp-button px-2.5" data-variant="ghost">Leaderboard</Link>
        <Link to="/settings" className="tp-button px-2.5" data-variant="ghost">Settings</Link>
      </nav>
    </Page>
  )
}

/** A way to play: a big button with a one-line description under its name. */
function ChoiceLink({ choice, primary }: { choice: Choice; primary: boolean }) {
  return (
    <Link to={choice.to} className="tp-button justify-start gap-3 py-3 text-left" data-variant={primary ? 'primary' : undefined}>
      <Icon name={choice.icon} size={26} className="w-8 shrink-0" />
      <span className="grid gap-0.5">
        <span>{choice.title}</span>
        <span className="text-sm font-normal opacity-80">{choice.text}</span>
      </span>
    </Link>
  )
}
