# Adopting the design kit

For the feature agent. The kit lives in `client/src/design/` (spec: `DESIGN-SYSTEM.md`, live
preview: `/styleguide`). Everything is presentational; your hooks, state and hub code stay as they
are. This guide maps each existing component to its replacement so it can be done in one pass.

```ts
import { Tile, TileGhost, TableSurface, DotGrid, TileGrid, Rack, TrayButton, ActionToken,
  Button, Sheet, Toast, Icon, PlayerMarker, sound, haptics } from '../design'
```

Importing from `../design` pulls in `design.css` (fonts, textures, `tp-*` classes) and installs
the spring curves as CSS variables. Tailwind gets the tokens too: `bg-table`, `bg-tray`, `bg-tile`,
`text-ink`, `bg-action`, `text-alert`, `bg-player-1…8`, `font-tile`, `font-ui`.

## E2E selectors to keep

`solo.spec.ts` relies on these. Every primitive passes through extra props (`data-*`, `role`,
`aria-*`, handlers, `ref`), so keep them on the new elements:

- `data-testid="grid"`, `data-testid="rack"`, `data-drop="grid" | "rack" | "swap"`
- each tile wrapper's `data-tile`, `data-letter`, `data-cell`, `role="button"`, `aria-label`
- button names `GO!`, `DONE!` (exact), `/SWAP/`, `Return all tiles to rack`, `Play again`, `Swap for 3`, `Return all`
- `getByRole('status')` for toasts; `stat-pool`, `result-time`, `result-words`, text `Solved!`

`ActionToken`'s accessible name is its imprint plus its `sub` line ("SWAP 1 for 3"). The tests match
`DONE!` exactly, so either don't give DONE! a `sub`, or pass `aria-label="DONE!"`. In the busy
state the imprint reads "Checking", so add `aria-label="DONE!"` there if a test clicks it mid-check.

## Global (one-time)

| File | Change |
|---|---|
| `src/index.css` | `body`: `font-family: var(--font-ui)`; `html, body, #root` background `#0E4D3B` (the `table` token). The theme import is already there. |
| `index.html` | `<meta name="theme-color" content="#0E4D3B">` |
| Settings (M6) | Sound toggle bound to `sound.enabled()` / `sound.setEnabled()` (off by default), haptics to `haptics.*` (on by default). |

## Component by component

### `TileFace` → `Tile`

| TileFace prop | Tile prop |
|---|---|
| `letter`, `size` | same |
| `selected` | `state="selected"` |
| `ghost` | use `TileGhost` instead (below) |
| `dimmed` (the drag source) | `imprint` |
| `highlight` | `word="valid"` |

New: `word="invalid"` (dashed underline), `shakeKey` (change it to shake), `settleKey` /
`settleOnMount` (drop bounce), `tilt`. `Tile` renders its own wrapper div; put your
`data-tile`/`role`/handlers on it directly (it forwards props and `ref`) or keep your wrapper.
Then delete `TileFace.tsx`.

### Drag ghost in `SoloPage` → `TileGhost` (the 60 fps fix)

Today `useTileInteraction` calls `setDrag({... x, y})` on every pointermove, which re-renders the
whole page each frame. Instead:

1. Keep `drag` state for *start/end* only (tile id, letter, source).
2. Give the hook a `onDragMove?: (x, y) => void` option (or return a ref) and call it from the
   pointermove handler instead of `setDrag`.
3. Render `{drag && <TileGhost ref={ghostRef} letter={drag.letter} size={52} x={drag.x} y={drag.y} />}`
   and pass `onDragMove: (x, y) => ghostRef.current?.moveTo(x, y)`.

`TileGhost` writes `transform` straight to the DOM and tilts toward the drag direction. Measured
in the styleguide at 4× CPU throttle: median frame 16.7 ms, p95 16.8 ms.

For SWAP drop feedback, also track whether the pointer is over `[data-drop=swap]` during the move
(you already hit-test drop targets on pointerup) and pass `drop={over ? 'over' : drag ? 'armed' : null}`.

### `GridSurface`

- Root div: render `<TableSurface ref={surface} data-drop="grid" data-testid="grid" className="relative flex-1 min-h-0 overflow-hidden touch-none" …handlers>`.
  Remove `bg-stone-800` and the inline radial-gradient `backgroundImage/Size/Position`.
- First child of the transformed world layer: `<DotGrid near={tiles} />` (cells are in grid
  coordinates; it uses `CELL = 48` by default). Panning moves it with the layer, no repaint.
- Each tile: `<Tile letter size={CELL - 4} state={t.id === selectedId ? 'selected' : 'resting'} imprint={t.id === draggingId} settleKey={`${t.x},${t.y}`} settleOnMount={!initialRender} />`.
  `settleKey` replays the bounce when a tile moves to a new cell; `settleOnMount` covers tiles
  arriving from the rack (skip it on the first render / reconnect so a restored grid doesn't bounce).
- Rejected placement (`ActionRejected`): bump a per-tile counter and pass it as `shakeKey` on the
  tile that snapped back, plus `sound.play('error')` and `haptics.play('error')`.
- Word marks: `word="valid"` / `"invalid"` per tile from `board.ts` word extraction once the
  dictionary verdict is known (Assist, M6). Until then leave `word` unset.

### `Rack` → design `Rack` + `TrayButton`

```tsx
<Rack data-drop="rack" data-testid="rack" onClick={…same handler…}
  count={tiles.length === 0 ? 'Rack empty' : `${tiles.length} tile${tiles.length === 1 ? '' : 's'}`}
  tools={<>
    <TrayButton icon="shuffle" aria-label="Shuffle rack" onClick={onShuffle} />
    <TrayButton icon="sort" aria-label="Sort rack A to Z" onClick={onAlphabetize} />
    <TrayButton icon="returnAll" aria-label="Return all tiles to rack" disabled={!canReturnAll} onClick={onReturnAll}>All</TrayButton>
  </>}>
  {tiles.map((t) => <Tile key={t.id} data-tile={t.id} data-letter={t.letter} role="button" … size={46} />)}
</Rack>
```

Rack tiles at 46 px wrap to two rows at 9+ tiles on a 390 px phone (decision 18 stands).
Drop the `⤮`, `A→Z`, `↩` text glyphs; the icons replace them.

### `ActionBar` → `ActionToken`

```tsx
<div className="flex gap-3 px-3.5 pt-1.5 pb-4">   {/* sits on the table, no bar background */}
  <ActionToken variant="swap" data-drop="swap" onClick={onSwapTap}
    state={poolCount < 3 ? 'disabled' : 'quiet'} drop={…} sub={poolCount < 3 ? 'Pool under 3' : '1 for 3'} className="flex-1" />
  <ActionToken variant="done" aria-label="DONE!" onClick={onDone} className="flex-[1.4]"
    state={checkingDone ? 'busy' : rackEmpty ? 'available' : 'disabled'} />
</div>
```

Classic (M2): DRAW! is `available` when the rack is empty and the pool can deal; DONE! is
`available` when the pool is low; otherwise `quiet` (still tappable) or `disabled` (sunk). Only one
of them should be `available` at a time. No `animate-pulse`: the token pops once by itself.
On a successful Draw: `sound.play('shff')`, `haptics.play('draw')`.

### `TopBar`

Make it transparent on the table (it sits inside the `TableSurface` or uses `bg-table`). Replace
the uppercase `Pool` / `Time` labels with `<Icon name="pool" />` and `<Icon name="clock" />` before the
numbers (keep `data-testid="stat-pool"` / `stat-time` on the number spans; give each icon a
`title` so screen readers still hear "Pool"). Quit: `<Icon name="close" />` in a 44 px ghost button.
Opponent strip (M2): `<PlayerMarker seat={i} size={16} />` + name + count.

### `Toast` → design `Toast`

Keep the existing positioning wrapper and the 2.8 s timer; swap the inner div:
`<Toast key={toast.id} id={toast.id} tone={toast.tone === 'error' ? 'error' : 'info'}>{toast.text}</Toast>`.
Remove the `⚠ ` prefix (the glyph does that job). It already has `role="status"`.

### `Dialog` / `DialogButton` → `Sheet` / `Button`

`<Sheet title actions>{children}</Sheet>` takes the same props as `Dialog`. `DialogButton primary`
→ `<Button variant="primary">`, otherwise `<Button>`.

### `ResultsView`

- Root: `TableSurface` with the same fixed/overflow classes instead of `bg-stone-950`.
- Title: `<h1 className="tp-display" style={{ fontSize: 44 }}>Solved!</h1>` (chalk, not amber).
- `MiniGrid` → `<TileGrid tiles={results.winningGrid} width={340} height={300} maxCell={36} />`.
- Words: keep the `<ul data-testid="result-words">` but render each word as a row of small
  `Tile`s (size 30) or as plain chalk text; drop `font-mono tracking-wider` and uppercase labels
  ("4 words" in sentence case).
- Buttons: Play again → `<Button variant="primary" size="lg">`, Change hand size → `<Button>`,
  Home → `<Button variant="ghost">`.

### `Landing`

`<TableSurface className="min-h-dvh …">`; the four rotated letters → `<Tile size={56} style={{ rotate }} />`;
title `tp-display` in chalk; Play Solo → `className="tp-button" data-variant="primary" data-size="lg"`
on the `Link`; "coming soon" items → `<Button disabled>` with the note in sentence case.

### `SoloPage` setup screen

Background `TableSurface`. GO! → `<ActionToken variant="go" state={busy ? 'busy' : 'available'} />`
(name stays "GO!"; add `aria-label="GO!"` for the busy state). Range input: `accent-color: var(--color-action)`.
Back → `<Button variant="ghost">`.

### `ConnectionBanner`

Use `<Toast tone="error">` pinned to the bottom (same text), instead of a full-width rose bar.

## TV (M3), new code

- Lobby: `LobbyCode` (code as giant tiles, URL, `qr` slot) + a row of `PlayerPanel`s without
  children. Reference layout: `/styleguide?view=lobby`.
- In game: `PlayerPanel` per player (`seat`, `name`, `tilesLeft`, `vip`, `status="frozen"` +
  `statusText`, `spotlight`). DESIGN.md wants a canvas per panel; until then `TileGrid` sized to
  the panel body works, and the canvas renderer should take colors from `tokens.ts`
  (`color.tile`, `color.tileEdge`, `color.ink`, `font.tile`). Reference: `/styleguide?view=tv`.
- Ticker: `<Toast size="tv">`.

## Things the kit deliberately does not do

- Decide states. `available`, `selected`, `word`, `frozen` all come from your state.
- Timers, focus traps, positioning of toasts and dialogs.
- The scripted GO! / DRAW! / win sequences. `Tile faceDown` + `playPop` / `playSettle` from
  `motion.ts` are the building blocks.
