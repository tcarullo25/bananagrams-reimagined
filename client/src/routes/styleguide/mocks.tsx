import {
  ActionToken, CELL, DotGrid, Icon, LobbyCode, PlayerMarker, PlayerPanel, Rack, TableSurface, Tile, TileGrid, Toast, TrayButton,
} from '../../design'
import { phoneGrid, phoneRack, sampleQrModules, tvPlayers } from './sampleData'

/* ------------------------------------------------------------------------------------------------
 * Phone game screen, 390 × 844
 * ---------------------------------------------------------------------------------------------- */

export function PhoneMock({ variant = 'mid' }: { variant?: 'mid' | 'draw' }) {
  const rackEmpty = variant === 'draw'
  const rack = rackEmpty ? [] : phoneRack
  const grid = rackEmpty
    ? [...phoneGrid,
      ...[['I', 3, 4], ['Q', 3, 5], ['U', 3, 6], ['E', 3, 7]].map(([l, x, y]) => ({ id: `${x},${y}`, x: x as number, y: y as number, letter: l as string, word: 'valid' as const }))]
    : phoneGrid
  const cols = 6
  return (
    <div className="tp-ui" style={{ width: 390, height: 844, display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>
      <TableSurface style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <PhoneTopBar pool={rackEmpty ? 22 : 37} clock={rackEmpty ? '6:48' : '4:12'} />

        <div style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: (390 - cols * CELL) / 2, top: rackEmpty ? 26 : 92 }}>
            <DotGrid near={grid} />
            {grid.map((t) => (
              <Tile key={t.id} letter={t.letter} size={CELL - 4} word={t.word}
                style={{ position: 'absolute', left: t.x * CELL + 2, top: t.y * CELL + 2 }} />
            ))}
          </div>
          {!rackEmpty && (
            <div style={{ position: 'absolute', top: 14, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
              <Toast>Leo drew. Everyone takes 1.</Toast>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12, padding: '6px 14px 16px' }}>
          <ActionToken variant="swap" sub="1 for 3" style={{ flex: 1 }} />
          {rackEmpty
            ? <ActionToken variant="draw" state="available" style={{ flex: 1.4 }} />
            : <ActionToken variant="draw" state="disabled" sub="Use every tile first" style={{ flex: 1.4 }} />}
        </div>
      </TableSurface>

      <Rack
        count={rackEmpty ? '0 tiles' : `${rack.length} tiles`}
        tools={<>
          <TrayButton icon="shuffle" aria-label="Shuffle rack" />
          <TrayButton icon="sort" aria-label="Sort rack A to Z" />
          <TrayButton icon="returnAll" disabled={rackEmpty}>All</TrayButton>
        </>}
        empty="Rack empty. DRAW! for everyone."
      >
        {rack.map((l, i) => <Tile key={i} letter={l} size={46} state={i === 2 ? 'selected' : 'resting'} />)}
      </Rack>
    </div>
  )
}

function PhoneTopBar({ pool, clock }: { pool: number; clock: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px 10px', fontSize: 17, fontWeight: 700, borderBottom: '1px solid rgb(0 0 0 / .25)', boxShadow: '0 1px 0 rgb(255 255 255 / .05)' }}>
      <button type="button" aria-label="Quit to home" className="tp-traybtn" style={{ background: 'transparent', boxShadow: 'none', padding: 0, width: 40, marginLeft: -8 }}>
        <Icon name="close" />
      </button>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="pool" size={20} />{pool}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontVariantNumeric: 'tabular-nums' }}><Icon name="clock" size={20} />{clock}</span>
      <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 12, fontSize: 15 }}>
        {tvPlayers.slice(1, 3).map((p) => (
          <span key={p.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <PlayerMarker seat={p.seat} size={16} />{p.name} <span style={{ opacity: 0.75 }}>{p.tilesLeft}</span>
          </span>
        ))}
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------------------------------------
 * TV, 1920 × 1080
 * ---------------------------------------------------------------------------------------------- */

export function TvGameMock() {
  return (
    <TableSurface tone="tv" className="tp-ui" style={{ width: 1920, height: 1080, display: 'flex', flexDirection: 'column', padding: '28px 44px 44px', gap: 26 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 48, height: 88, fontSize: 44, fontWeight: 800 }}>
        <span>Round 2</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}><Icon name="pool" size={44} />37 in the pool</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12, fontVariantNumeric: 'tabular-nums' }}><Icon name="clock" size={44} />4:12</span>
        <span style={{ marginLeft: 'auto' }}>
          <Toast size="tv" tone="success">Maya DRAW! Everyone takes 1</Toast>
        </span>
      </div>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gridTemplateRows: 'repeat(2, 1fr)', gap: 30, minHeight: 0 }}>
        {tvPlayers.map((p) => (
          <PlayerPanel key={p.name} seat={p.seat} name={p.name} tilesLeft={p.tilesLeft} vip={p.vip}
            status={p.frozen ? 'frozen' : 'playing'} statusText={p.frozen} spotlight={p.spotlight}>
            <TileGrid tiles={p.grid} width={540} height={330} maxCell={58} label={`${p.name}'s grid`} />
          </PlayerPanel>
        ))}
      </div>
    </TableSurface>
  )
}

export function TvLobbyMock() {
  const joined = tvPlayers.slice(0, 4)
  return (
    <TableSurface tone="tv" className="tp-ui" style={{ width: 1920, height: 1080, display: 'flex', flexDirection: 'column', padding: '56px 96px 64px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline' }}>
        <span className="tp-display" style={{ fontSize: 72 }}>Tile Party</span>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 12, fontSize: 36, fontWeight: 700 }}>
          <Icon name="soundOn" size={40} />Sound on
        </span>
      </div>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <LobbyCode code="KRVT" joinUrl="tileparty.games" qr={<SampleQr size={300} />} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 28 }}>
        {joined.map((p) => (
          <PlayerPanel key={p.name} seat={p.seat} name={p.name} vip={p.vip} style={{ padding: '26px 30px' }} />
        ))}
      </div>
      <p style={{ marginTop: 36, fontSize: 40, fontWeight: 600, opacity: 0.85 }}>
        {joined.length} players in. Maya starts the game when everyone is here.
      </p>
    </TableSurface>
  )
}

function SampleQr({ size }: { size: number }) {
  const m = sampleQrModules()
  const n = m.length
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" role="img" aria-label="Sample QR code">
      {m.flatMap((row, y) => row.map((on, x) => on ? <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill="var(--tp-ink)" /> : null))}
    </svg>
  )
}
