import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  ActionToken, Button, CELL, DotGrid, LobbyCode, PlayerMarker, PlayerPanel, Rack, TableSurface, Tile, TileGhost, TileGrid,
  Sheet, Toast, TrayButton, color, haptics, players, sound, springEasing, springs, type SpringName, type TileGhostHandle,
} from '../../design'
import { PhoneMock, TvGameMock, TvLobbyMock } from './mocks'
import { gridOf, tvPlayers } from './sampleData'

/**
 * /styleguide: every primitive in every state, plus mock phone and TV screens.
 * `?view=phone`, `?view=phone-draw`, `?view=tv`, `?view=lobby` render one mock full-bleed (for screenshots).
 */
export default function StyleguidePage() {
  const [params] = useSearchParams()
  const view = params.get('view')
  useEffect(() => { document.title = 'Styleguide · Tile Party' }, [])

  if (view === 'phone') return <PhoneMock />
  if (view === 'phone-draw') return <PhoneMock variant="draw" />
  if (view === 'tv') return <TvGameMock />
  if (view === 'lobby') return <TvLobbyMock />

  return (
    <TableSurface className="tp-ui" style={{ minHeight: '100dvh' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 16px 80px' }}>
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 16 }}>
          <div style={{ display: 'flex', gap: 6 }} aria-hidden>
            {'KIT'.split('').map((c, i) => <Tile key={i} letter={c} size={52} style={{ rotate: `${[-4, 2, -1.5][i]}deg` }} />)}
          </div>
          <div>
            <h1 className="tp-display" style={{ fontSize: 44, margin: 0 }}>Game night on a real table</h1>
            <p style={{ margin: '6px 0 0', fontSize: 17, opacity: 0.85 }}>The Tile Party design kit. Spec in DESIGN-SYSTEM.md, adoption guide in MIGRATION.md.</p>
          </div>
          <SoundToggles />
        </header>

        <Section title="Tiles">
          <TileStates />
        </Section>

        <Section title="Try it: drag, drop, shake">
          <TilePlayground />
        </Section>

        <Section title="Action tokens">
          <TokenStates />
        </Section>

        <Section title="Buttons and dialog">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <Button variant="primary" size="lg">Play again</Button>
            <Button>Change hand size</Button>
            <Button variant="ghost">Home</Button>
            <Button disabled>Join room</Button>
          </div>
          <div style={{ position: 'relative', marginTop: 24, height: 230, overflow: 'hidden', borderRadius: 12, transform: 'translateZ(0)' }}>
            <div style={{ position: 'absolute', inset: 0 }}>
              <SheetPreview />
            </div>
          </div>
        </Section>

        <Section title="Rack">
          <div style={{ maxWidth: 420 }}>
            <Rack count="9 tiles" tools={<>
              <TrayButton icon="shuffle" aria-label="Shuffle rack" />
              <TrayButton icon="sort" aria-label="Sort rack A to Z" />
              <TrayButton icon="returnAll">All</TrayButton>
            </>}>
              {['R', 'E', 'Q', 'U', 'I', 'T', 'N', 'A', 'L'].map((l, i) => <Tile key={i} letter={l} size={46} state={i === 2 ? 'selected' : 'resting'} />)}
            </Rack>
          </div>
          <div style={{ maxWidth: 420, marginTop: 20 }}>
            <Rack count="0 tiles" tools={<TrayButton icon="returnAll" disabled>All</TrayButton>} empty="Rack empty. DRAW! for everyone." />
          </div>
        </Section>

        <Section title="Toasts">
          <ToastStates />
        </Section>

        <Section title="Palette">
          <Palette />
        </Section>

        <Section title="Type">
          <TypeSpecimen />
        </Section>

        <Section title="Motion">
          <MotionCurves />
        </Section>

        <Section title="TV panels">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 520px), 1fr))', gap: 24 }}>
            <PlayerPanel seat={0} name="Maya" tilesLeft={4} vip style={{ height: 380 }}>
              <TileGrid tiles={tvPlayers[0].grid} width={460} height={260} label="Maya's grid" />
            </PlayerPanel>
            <PlayerPanel seat={3} name="Sam" tilesLeft={11} status="frozen" statusText="Frozen 0:08" style={{ height: 380 }}>
              <TileGrid tiles={tvPlayers[3].grid} width={460} height={260} label="Sam's grid" />
            </PlayerPanel>
            <PlayerPanel seat={2} name="Priya" status="winner" style={{ height: 380 }}>
              <TileGrid tiles={gridOf([['BRIGHT', 0, 0, 'across'], ['BEAK', 0, 0, 'down'], ['GLOW', 3, 0, 'down'], ['KNOW', 0, 3, 'across'], ['TIDE', 5, 0, 'down']], 'valid')} width={460} height={260} label="Priya's grid" />
            </PlayerPanel>
            <PlayerPanel seat={6} name="Rosalind" status="left" style={{ height: 380 }} />
          </div>
        </Section>

        <Section title="TV lobby code">
          <Scaled width={1920} height={640}>
            <TableSurface tone="tv" style={{ width: 1920, height: 640, padding: 80 }}>
              <LobbyCode code="KRVT" joinUrl="tileparty.games" />
            </TableSurface>
          </Scaled>
        </Section>

        <Section title="Phone game screen, 390 × 844">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28 }}>
            <Frame><PhoneMock /></Frame>
            <Frame><PhoneMock variant="draw" /></Frame>
          </div>
        </Section>

        <Section title="TV in game, 1920 × 1080">
          <Scaled width={1920} height={1080}><TvGameMock /></Scaled>
        </Section>

        <Section title="TV lobby, 1920 × 1080">
          <Scaled width={1920} height={1080}><TvLobbyMock /></Scaled>
        </Section>
      </div>
    </TableSurface>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 56 }}>
      <h2 style={{ margin: '0 0 18px', fontSize: 24, fontWeight: 800 }}>{title}</h2>
      {children}
    </section>
  )
}

function Caption({ children }: { children: React.ReactNode }) {
  return <div style={{ marginTop: 14, fontSize: 14, fontWeight: 600, opacity: 0.8, textAlign: 'center' }}>{children}</div>
}

function Specimen({ caption, children, width = 96 }: { caption: string; children: React.ReactNode; width?: number }) {
  return (
    <div style={{ width, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ height: 70, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>{children}</div>
      <Caption>{caption}</Caption>
    </div>
  )
}

function TileStates() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '22px 10px' }}>
      <Specimen caption="Resting"><Tile letter="Q" size={56} /></Specimen>
      <Specimen caption="Selected"><Tile letter="U" size={56} state="selected" /></Specimen>
      <Specimen caption="Lifted"><Tile letter="I" size={56} state="lifted" tilt={-4} /></Specimen>
      <Specimen caption="Valid word"><Tile letter="Z" size={56} word="valid" /></Specimen>
      <Specimen caption="Invalid word"><Tile letter="X" size={56} word="invalid" /></Specimen>
      <Specimen caption="Imprint"><Tile letter="E" size={56} imprint /></Specimen>
      <Specimen caption="Face down"><Tile letter="D" size={56} faceDown /></Specimen>
      <Specimen caption="Phone grid, 44" width={196}>
        <div style={{ display: 'flex', gap: 4 }}>{'WREN'.split('').map((l, i) => <Tile key={i} letter={l} size={CELL - 4} word="valid" />)}</div>
      </Specimen>
      <Specimen caption="Zoomed out, 20px letters" width={140}>
        <div style={{ display: 'flex', gap: 2 }}>{'OPEN'.split('').map((l, i) => <Tile key={i} letter={l} size={30} />)}</div>
      </Specimen>
    </div>
  )
}

function TilePlayground() {
  const [settle, setSettle] = useState(0)
  const [shake, setShake] = useState(0)
  const [valid, setValid] = useState(false)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const ghost = useRef<TileGhostHandle>(null)

  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => ghost.current?.moveTo(e.clientX, e.clientY)
    const up = () => { setDrag(null); setSettle((n) => n + 1); sound.play('clack'); haptics.play('place') }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [drag])

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 28 }}>
      <div style={{ position: 'relative', width: 280, maxWidth: '100%', height: 150, borderRadius: 12, overflow: 'hidden', boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / .2)' }}>
        <div style={{ position: 'absolute', left: 16, top: 30 }}>
          <DotGrid near={[{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }]} cell={CELL} />
          {['S', 'T', 'A', 'R'].map((l, i) => (
            <Tile
              key={i}
              letter={l}
              size={CELL - 4}
              word={valid ? 'valid' : i === 3 && shake % 2 === 1 ? 'invalid' : null}
              settleKey={i === 0 ? settle : undefined}
              shakeKey={i === 3 ? shake : undefined}
              imprint={i === 0 && drag !== null}
              className="tp-tile-hit"
              tabIndex={i === 0 ? 0 : -1}
              role={i === 0 ? 'button' : undefined}
              aria-label={i === 0 ? 'Drag me' : undefined}
              style={{ position: 'absolute', left: i * CELL + 2, top: 2, cursor: i === 0 ? 'grab' : undefined, touchAction: 'none' }}
              onPointerDown={i === 0 ? (e) => { e.preventDefault(); setDrag({ x: e.clientX, y: e.clientY }) } : undefined}
              onKeyDown={i === 0 ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSettle((n) => n + 1) } } : undefined}
            />
          ))}
        </div>
        <div style={{ position: 'absolute', left: 16, bottom: 12, fontSize: 14, opacity: 0.8 }}>Drag the S anywhere, then let go.</div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <TrayButton onClick={() => { setSettle((n) => n + 1); sound.play('clack') }}>Drop</TrayButton>
        <TrayButton onClick={() => { setShake((n) => n + 1); sound.play('error'); haptics.play('error') }}>Shake</TrayButton>
        <TrayButton onClick={() => setValid((v) => !v)} aria-pressed={valid}>{valid ? 'Unstamp' : 'Stamp word'}</TrayButton>
        <TrayButton onClick={() => { sound.play('shff'); haptics.play('draw') }}>Draw sound</TrayButton>
      </div>
      {drag && <TileGhost ref={ghost} letter="S" size={52} x={drag.x} y={drag.y} />}
    </div>
  )
}

function TokenStates() {
  const [drawOn, setDrawOn] = useState(false)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '26px 16px', maxWidth: 1000 }}>
      <TokenCell caption="DRAW! available"><ActionToken variant="draw" state="available" /></TokenCell>
      <TokenCell caption="DRAW! not yet"><ActionToken variant="draw" state="disabled" sub="Use every tile first" /></TokenCell>
      <TokenCell caption="DONE! available"><ActionToken variant="done" state="available" /></TokenCell>
      <TokenCell caption="DONE! quiet"><ActionToken variant="done" /></TokenCell>
      <TokenCell caption="DONE! checking"><ActionToken variant="done" state="busy" /></TokenCell>
      <TokenCell caption="SWAP quiet"><ActionToken variant="swap" sub="1 for 3" /></TokenCell>
      <TokenCell caption="SWAP, holding a tile"><ActionToken variant="swap" drop="armed" sub="Tap to swap Q" /></TokenCell>
      <TokenCell caption="SWAP, tile over it"><ActionToken variant="swap" drop="over" sub="Let go to swap" /></TokenCell>
      <TokenCell caption="SWAP, pool too low"><ActionToken variant="swap" state="disabled" sub="Pool under 3" /></TokenCell>
      <TokenCell caption="GO! on the setup screen"><ActionToken variant="go" state="available" /></TokenCell>
      <TokenCell caption="Becomes available: pops once">
        <ActionToken variant="draw" state={drawOn ? 'available' : 'disabled'} disabled={false} onClick={() => setDrawOn((v) => !v)} sub={drawOn ? undefined : 'Tap to toggle'} />
      </TokenCell>
    </div>
  )
}

function SheetPreview() {
  // The real Sheet is position: fixed; the transformed parent above contains it for the preview.
  return (
    <Sheet title="Swap Q?" actions={<><Button>Cancel</Button><Button variant="primary">Swap for 3</Button></>}>
      It goes back in the pool and you get 3 random tiles.
    </Sheet>
  )
}

function TokenCell({ caption, children }: { caption: string; children: React.ReactNode }) {
  return <div>{children}<Caption>{caption}</Caption></div>
}

function ToastStates() {
  const [n, setN] = useState(0)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 18 }}>
      <Toast key={`a${n}`} id={n}>Leo drew. Everyone takes 1.</Toast>
      <Toast key={`b${n}`} id={n} tone="success">QI isn&rsquo;t&hellip; wait, QI is valid!</Toast>
      <Toast key={`c${n}`} id={n} tone="error">ZOOT isn&rsquo;t a word.</Toast>
      <TrayButton onClick={() => setN((x) => x + 1)}>Drop them again</TrayButton>
      <Scaled width={1300} height={130}>
        <div style={{ padding: 20 }}><Toast size="tv" tone="error">Sam froze for 10 seconds: VEXT isn&rsquo;t a word</Toast></div>
      </Scaled>
    </div>
  )
}

function Palette() {
  const named: [string, string, string][] = [
    ['table', color.table, 'Bottle-green baize'],
    ['tray', color.tray, 'Walnut'],
    ['tile', color.tile, 'Ivory bakelite'],
    ['tileEdge', color.tileEdge, 'Butterscotch edge'],
    ['ink', color.ink, 'Letterpress ink'],
    ['action', color.action, 'Marigold'],
    ['alert', color.alert, 'Brick'],
  ]
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 14 }}>
        {named.map(([k, hex, desc]) => (
          <div key={k} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span style={{ width: 44, height: 44, borderRadius: 7, background: hex, boxShadow: 'inset 0 0 0 2px rgb(244 231 200 / .35), 2px 3px 0 rgb(0 0 0 / .3)' }} />
            <span style={{ fontSize: 14, lineHeight: 1.3 }}><b style={{ fontSize: 16 }}>{k}</b><br />{desc}<br /><span style={{ opacity: 0.7 }}>{hex}</span></span>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 14, marginTop: 22 }}>
        {players.map((p, i) => (
          <div key={p.name} className="tp-panel" style={{ '--pc': p.hex, padding: '18px 16px', minHeight: 0, fontSize: 16, fontWeight: 700, display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 } as React.CSSProperties}>
            <PlayerMarker seat={i} size={24} tone="onColor" />
            <span>{p.name}<br /><span style={{ fontWeight: 500, fontSize: 13, opacity: 0.85 }}>{p.hex}</span></span>
          </div>
        ))}
      </div>
    </>
  )
}

function TypeSpecimen() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 32 }}>
      <div>
        <div className="tp-display" style={{ fontSize: 64 }}>QUIZZED</div>
        <p style={{ fontSize: 16, lineHeight: 1.45, opacity: 0.9, maxWidth: 440 }}>
          <b>Fraunces Black, soft.</b> Tiles, token imprints, the room code and a few big moments. The soft axis rounds
          every serif, so a capital looks moulded, like the piece it&rsquo;s printed on.
        </p>
      </div>
      <div>
        <div style={{ fontSize: 24, fontWeight: 800 }}>Leo drew. Everyone takes 1.</div>
        <div style={{ fontSize: 18, fontWeight: 700, marginTop: 6 }}>Play again</div>
        <div style={{ fontSize: 16, marginTop: 6 }}>Use every tile in one connected crossword, as fast as you can.</div>
        <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, opacity: 0.85 }}>9 tiles · pool 37 · Il1 O0</div>
        <p style={{ fontSize: 16, lineHeight: 1.45, opacity: 0.9, maxWidth: 440 }}>
          <b>Atkinson Hyperlegible Next.</b> Everything else, in sentence case. Built for low-vision readers, which is
          the same problem as a TV across the room or a phone in sunlight.
        </p>
      </div>
    </div>
  )
}

function MotionCurves() {
  const names = Object.keys(springs) as SpringName[]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 18 }}>
      {names.map((n) => {
        const { easing, durationMs } = springEasing(n)
        const pts = easing.slice(7, -1).split(', ').map(Number)
        const d = pts.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i / (pts.length - 1)) * 150},${70 - v * 45}`).join(' ')
        const s = springs[n]
        return (
          <div key={n}>
            <svg width={150} height={84} style={{ display: 'block' }} aria-hidden>
              <line x1={0} x2={150} y1={25} y2={25} stroke="rgb(244 231 200 / .25)" strokeDasharray="3 4" />
              <path d={d} fill="none" stroke="var(--tp-action)" strokeWidth={2.5} />
            </svg>
            <div style={{ fontSize: 16, fontWeight: 800 }}>{n}</div>
            <div style={{ fontSize: 14, opacity: 0.8 }}>k {s.stiffness}, c {s.damping} · {durationMs} ms</div>
          </div>
        )
      })}
    </div>
  )
}

function SoundToggles() {
  const [on, setOn] = useState(sound.enabled())
  useEffect(() => sound.subscribe(setOn), [])
  return (
    <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
      <TrayButton icon={on ? 'soundOn' : 'soundOff'} aria-pressed={on} onClick={() => { sound.setEnabled(!on); if (!on) sound.play('clack') }}>
        {on ? 'Sound on' : 'Sound off'}
      </TrayButton>
    </div>
  )
}

/** Shows a fixed-size mock scaled down to the available width. */
function Scaled({ width, height, children, frame }: { width: number; height: number; children: React.ReactNode; frame?: React.CSSProperties }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [width])
  return (
    <div ref={box} data-scaled style={{ width: '100%', height: height * scale, overflow: 'hidden', borderRadius: 6, boxShadow: '0 6px 24px rgb(0 0 0 / .35)', ...frame }}>
      <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  )
}

/** A phone-shaped frame; scales the 390 × 844 mock down on screens narrower than that. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ width: 'min(390px, calc(100% - 16px))', margin: 8 }}>
      <Scaled width={390} height={844} frame={{ borderRadius: 28, boxShadow: '0 0 0 8px rgb(0 0 0 / .55), 0 18px 40px rgb(0 0 0 / .45)' }}>{children}</Scaled>
    </div>
  )
}

