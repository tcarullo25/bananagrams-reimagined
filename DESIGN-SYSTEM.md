# Tile Party design system: "Game night on a real table"

The tiles are the hero. Everything else is quiet and gets out of their way.

Code lives in `client/src/design/`. A live preview of every primitive is at `/styleguide`
(`/styleguide?view=phone` and `/styleguide?view=tv` render just the mock screens, full bleed).
`MIGRATION.md` (repo root) says which existing components should switch to which primitives.

---

## 1. Palette

Seven named tokens. Every other color in the kit is one of these, a player color, or a
transparent black/white used for light and shadow.

| Token | Hex | Role |
|---|---|---|
| `table` | `#0E4D3B` | Bottle-green baize. The play surface on phones, and the backdrop on the TV (darkened to `#08251C` at the edges by a vignette, not a second token). |
| `tray` | `#6B4226` | Walnut. The rack tray and the edge of quiet tokens. |
| `tile` | `#F4E7C8` | Ivory bakelite. Tile body, and the "chalk" color for text sitting directly on the table. |
| `tileEdge` | `#C08A45` | Butterscotch. The visible thickness of a tile (bottom and right). |
| `ink` | `#24170E` | Letterpress brown-black. Letters, body text on light surfaces. |
| `action` | `#FFB627` | Marigold. The one "go" color: DRAW! / DONE! when available, selection rings, focus rings. |
| `alert` | `#A8341F` | Brick. Errors and invalid words. Always paired with a glyph or a dashed line. |

Contrast (WCAG): ink on tile 14.2:1, tile on table 8.0:1, ink on action 9.9:1, alert on tile 5.4:1,
tile on tray 7.0:1, action on table 5.6:1 (focus rings).

### Player colors

Each player color is a *patch of table* in that color: deep enough for ivory text (all ≥ 3.8:1, used
only at ≥ 32 px bold on TV, where 3:1 is the bar). Every player also gets a **shape marker**, so color
is never the only way to tell players apart.

| # | Name | Hex | Marker |
|---|---|---|---|
| 1 | Tomato | `#B23A24` | circle |
| 2 | Petrol | `#146478` | square |
| 3 | Mustard | `#8F6B0C` | triangle |
| 4 | Raspberry | `#A8285C` | diamond |
| 5 | Moss | `#4F7320` | hexagon |
| 6 | Cobalt | `#2B58B0` | plus |
| 7 | Tangerine | `#B85A14` | star |
| 8 | Cocoa | `#6B4630` | ring |

Order is chosen so the first four players (the common case) are as far apart in hue as possible.
No purple, indigo or violet; Cobalt sits at hue 218° (blue), not indigo.

---

## 2. Typefaces

**Tiles and display: Fraunces, Black (900), SOFT 100, WONK 0** (OFL, self-hosted, trimmed to
wght 700–900 with SOFT/WONK pinned: 52 KB).
Fraunces' "soft" axis rounds the ends of every serif and stroke, so a black capital looks *moulded*:
the same rounded-off edge you get on a pressed bakelite or a lathe-turned wooden piece. That ties the
letter to the object it's printed on. At black weight the counters stay open at 20 px (we tested
Q/U/I/Z/E/D/W/M/G/R/A/S/O on 44 px tiles against nine other heavy faces), and each capital has a
distinctive silhouette (Q's tail, G's spur, R's leg) that helps you glance-read a rack. The `opsz`
axis is kept, so the same family is tuned for 20 px tiles and a 200 px TV room code.
Also used for: the three action-token imprints (DRAW! SWAP DONE!), the room code, and the few
headings (GO!, results title). Nothing else.

**UI: Atkinson Hyperlegible Next, 400–800** (OFL, self-hosted, 34 KB).
Designed by the Braille Institute for low-vision readers: unambiguous I/l/1, O/0, wide apertures.
That is exactly the TV-at-3-meters and phone-in-daylight problem. It's a plain, sturdy grotesque, so
it stays out of the tiles' way, and it's clearly not Fraunces (no serifs, no contrast).
Sentence case everywhere. No tracked-out caps labels.

### Type scale

| Token | Phone | TV | Face | Use |
|---|---|---|---|---|
| `meta` | 14 / 1.3, 600 | 32 / 1.2, 700 | UI | counts, secondary info (TV never below 32) |
| `body` | 16 / 1.45, 500 | 36 / 1.3, 600 | UI | body, toasts |
| `label` | 18 / 1.2, 700 | 40 / 1.1, 700 | UI | buttons, player names |
| `title` | 24 / 1.15, 800 | 56 / 1.1, 800 | UI | dialog titles, TV top bar |
| `display` | 44 / 1.0, 900 | 96 / 1.0, 900 | Tile | GO!, "Solved!", winner |
| `tileLetter` | 0.58 × tile size, min 20 px | same | Tile | letters on tiles |

---

## 3. Spacing, radii, depth, z-index

Spacing is a 4 px base: `0, 2, 4, 8, 12, 16, 24, 32, 48, 64`. TV layouts use the same steps ×2.

**Radii are per element type**, because they are different objects:

| Element | Radius | Why |
|---|---|---|
| Tile | 16% of tile size (7 px at 44) | Moulded square, never a pill. |
| Action token | 12 px, plus a 4 px notch line | A chunky game chip. |
| Rack tray | 14 px outside, 8 px groove | Routed wood. |
| Table patch (TV panel) | 22 px | A felt mat with rounded corners. |
| Toast | 2 px | A paper slip. |
| Small tray button | 8 px | Peg on the tray. |
| Button | 10 px | A flat piece, thinner than a token. |
| Dialog sheet | 4 px | A score card. |
| Focus ring | follows the element + 4 px | |

**Depth** (tile thickness) is 7% of tile size, min 2 px: 3 px at 44 px tiles, 6 px on 88 px TV code tiles.

**Shadows are per tile state** (one cast shadow, rendered on a pseudo-element so state changes animate
`transform` and `opacity` only):

| State | Lift (y) | Scale | Cast shadow | Edge visible |
|---|---|---|---|---|
| resting | 0 | 1 | tight contact, 1×depth offset, 4 px blur, 38% | full depth |
| selected | −0.12×size | 1.04 | 3×depth offset, 12 px blur, 32% | full depth + marigold ring + raised |
| lifted (dragging) | −0.18×size | 1.08 | 6×depth offset, 22 px blur, 26% | full depth, tilt ±6° |
| pressed (valid word) | +1 px | 1 | 0.5×depth, 2 px blur | depth − 1 px, ink stamp bar under letter |
| invalid | 0 | 1 | as resting | dashed brick underline + shake |
| theme word (Theme Race) | 0 | 1 | as resting | wide double marigold bar + marigold rim |
| imprint (where a dragged tile came from) | — | — | none; a dent in the felt | none |

**Z-index:** table 0, tile 1, raised tile 2, chrome (top bar, tray, tokens) 20, results 50,
dialog 60, toast 70, drag ghost 80.

---

## 4. Tile anatomy

```
        ┌───────────────┐  ← 1 px inner top highlight (light hits the top lip)
        │  ░ ░  ░   ░ ░ │  ← body: ivory, 2-stop vertical gradient (lighter top) + 3% noise
        │      ██       │     = moulded bakelite, not a flat fill
        │     █  █      │  ← letter: Fraunces Black Soft, ink, 1 px light "deboss" below
        │    ██████     │     so it reads as pressed into the surface
        │    █    █     │
        │       ▀▀▀     │  ← stamp bar (only when part of a valid word)
        └───────────────┘▓
         ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓  ← edge: butterscotch, offset down-right by `depth`
          ░░░░░░░░░░░░░░░    ← cast shadow (pseudo-element, animated)
```

---

## 5. Motion

Motion answers player actions. Every interactive motion is a spring (`design/motion.ts`). Springs are
simulated once and turned into CSS `linear()` easing curves or Web Animations keyframes, so they run
on the compositor with no per-frame JavaScript. The drag ghost follows the pointer with direct
`transform` writes from a ref, never React state.

| Preset | Stiffness | Damping | Mass | ζ | Feel | Used for |
|---|---|---|---|---|---|---|
| `lift` | 520 | 30 | 1 | 0.66 | quick, a hair of overshoot | pick up, select |
| `settle` | 700 | 20 | 1 | 0.38 | lands and bounces once, small | drop onto a cell or rack |
| `shake` | 900 | 12 | 1 | 0.20 | starts with velocity, rattles ~4× | invalid move |
| `press` | 1000 | 42 | 1 | 0.66 | short, firm | valid word stamp, token press |
| `pop` | 420 | 15 | 1 | 0.37 | springy | DRAW!/DONE! becoming available, TV spotlight |
| `slip` | 260 | 22 | 1 | 0.68 | paper sliding to a stop | toast in |

Drag tilt: rotate toward horizontal pointer velocity, `clamp(vx × 0.012, −6°, 6°)`, eased back with the
`lift` spring when the pointer stops.

**Scripted moments** (the only non-reactive motion): GO! (tiles flip from face-down), DRAW!
(a tile slides out of the pool to every rack), the win. Nothing fades or slides in on page load.

**Reduced motion** (`prefers-reduced-motion: reduce`): every spring becomes a 1-frame change; shake is
replaced by its static cue (the dashed underline is already there); pop becomes an instant state
change. Meaning never depends on motion.

---

## 6. Sound and haptics

`design/sound.ts`: synthesized with Web Audio, no audio files. **On by default** (user request, was off),
persisted in `localStorage` (`tp.sound`). Sounds: `clack` (tile set down: short filtered click with a woody body),
`shff` (draw: band-passed noise sweep, 220 ms), `error` (two low soft blips), `lift` (tile back to the
rack: upward tick), `swap` (two crossing glides + shff), `go` (round start: rising arpeggio), `win`
(fanfare to a held chord), `lose` (three falling "aww" notes), `freeze` (icy chimes tumbling down), `ping`
(two-tone bell). The same sound twice within 40 ms plays once. The audio context is
only created on the first `play` after sound is turned on, so nothing touches audio before a gesture.

`design/music.ts` + `design/musicScore.ts`: background music, also synthesized (nothing to host). The
score is pure data (`notesAt(step)`: a 20-bar loop in C, I–vi–IV–V, 108 bpm, sections A and B plus a
4-bar break without drums or lead); `music.ts` schedules it with a short lookahead into its own gain
(0.16, fades in and out). **On by default** (user request), persisted (`tp.music`), separate from sound effects. Plays
only while a screen asks for it (`music.want()`, `useMusic`) and the tab is visible.

`design/haptics.ts`: `navigator.vibrate` where supported (Android Chrome; iOS Safari has none).
On by default, persisted (`tp.haptics`). Patterns: `place` 8 ms, `draw` 12-40-12, `error` 30-50-30.

---

## 7. Primitives

All presentational: props in, visuals out. No game logic, no SignalR, no app state.

| Primitive | Purpose |
|---|---|
| `Tile` | One letter piece. `state`: resting / selected / lifted; `word`: valid / invalid / theme; `settleKey` and `shakeKey` replay settle/shake; `imprint` shows the dent left behind. |
| `TileGhost` | The tile under your finger while dragging. Imperative `moveTo(x, y)` so it runs at 60 fps without re-rendering. |
| `TileGrid` | Static, auto-fitted grid of tiles (results, TV panels, mocks). |
| `TableSurface` | Baize background with felt texture. |
| `DotGrid` | Cell dots that only appear within ~2.5 cells of placed tiles (CSS mask, in world coordinates). |
| `Rack` | Walnut tray with a routed groove for tiles and a tools slot. `data-armed` rings the groove in marigold (a placed tile is held and can go back). |
| `TrayButton` | Small engraved peg button for the tray (shuffle, sort, return all). |
| `ActionToken` | DRAW! / SWAP / DONE! (and GO! on the setup screen). States: quiet, available, disabled (sunk flat), busy; SWAP adds `armed` (marigold: a tile it can take is held, tapped or dragged) and `over` (a dragged tile is on it). Fills its container's width. |
| `Button` | Everything that isn't a game piece (Play again, Cancel). UI face. Primary = ivory piece with ink text; secondary = dark bakelite; ghost = chalk text. Marigold stays reserved for DRAW!/DONE!. |
| `Sheet` | Dialog shell: a score card on a dimmed table. |
| `PlayerPanel` | TV felt mat in a player color, with stitched edge, shape marker, name, tiles left, status. |
| `PlayerMarker` | The player's shape in their color. |
| `Toast` | A paper slip dropped on the table. Tones: info, success, error, each with its own glyph. |
| `LobbyCode` | The room code as four giant tiles, with join URL and a QR slot. |
| `Icon` | The handful of SVG icons the kit needs, including the ways-to-play icons (clock, cpu, sparkle, trophy, phone, tv). No emoji anywhere in the UI. |

---

## 8. Wireframes

### Phone game screen (390 × 844)

```
┌──────────────────────────────────────┐
│ ✕   Pool 37            ● Maya 9  ■ Leo 12 │  top bar: on the table, chalk text
│                         4:12              │
├──────────────────────────────────────┤
│ · · · · · ·                              │
│ · · ┌─┐┌─┐┌─┐┌─┐┌─┐┌─┐ · ·              │  table: bottle-green baize,
│ · · │J││I││G││S││A││W│ · ·              │  dots only near tiles
│ · · └─┘└─┘└─┘└─┘└─┘└─┘ · ·              │
│ · · · · ┌─┐ · · ┌─┐ · ·                  │  valid word: ink stamp bars
│         │O│     │P│                      │
│         └─┘     └─┘ ← selected cell glow │
│         ┌─┐     ┌─┐                      │
│         │B│     │E│                      │
│         └─┘     └─┘                      │
│                                          │
│  ┌────────────┐      ┌────────────────┐  │
│  │   SWAP     │      │     DRAW!      │  │  tokens: SWAP quiet,
│  │ drop 1 → 3 │      │                │  │  DRAW!/DONE! marigold when live
│  └────────────┘▓     └────────────────┘▓ │
├══════════════════════════════════════╡
│  9 tiles          [⤮] [A–Z] [↩ all]    │  walnut tray
│ ╔══════════════════════════════════╗ │
│ ║ [R][E][Q][U][I][T][N][A][L]      ║ │  routed groove
│ ╚══════════════════════════════════╝ │
└──────────────────────────────────────┘
```

### TV lobby (1920 × 1080)

```
┌──────────────────────────────────────────────────────────────────┐
│  Tile Party                                         Sound on ♪     │
│                                                                    │
│        Join on your phone                                          │
│        tileparty.games/join                        ┌──────────┐    │
│                                                    │ ▓▓ ▓ ▓▓ │    │
│     ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐                │ ▓ QR  ▓ │    │
│     │  K  │ │  R  │ │  V  │ │  T  │                │ ▓▓ ▓ ▓▓ │    │
│     └─────┘ └─────┘ └─────┘ └─────┘▓               └──────────┘    │
│                                                                    │
│  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐                        │
│  │● Maya  │ │■ Leo   │ │▲ Priya │ │◆ Sam   │  ← a felt mat per player│
│  │  VIP   │ │        │ │        │ │        │                        │
│  └────────┘ └────────┘ └────────┘ └────────┘                        │
│                                                                    │
│  Maya starts the game from her phone                               │
└──────────────────────────────────────────────────────────────────┘
```

### TV in game (1920 × 1080, 6 players)

```
┌──────────────────────────────────────────────────────────────────┐
│ Round 2     Pool 37     4:12          Maya DRAW!  everyone +1      │  top bar on dark table
├──────────────────────────────────────────────────────────────────┤
│ ┌─● Maya ─── 9 left ─┐ ┌─■ Leo ──── 12 left ┐ ┌─▲ Priya ── 6 left ┐│
│ │                    │ │                    │ │                    ││
│ │   live grid,       │ │                    │ │                    ││
│ │   auto-fit         │ │                    │ │                    ││
│ └────────────────────┘ └────────────────────┘ └────────────────────┘│
│ ┌─◆ Sam ─── frozen ──┐ ┌─⬢ Ines ── 11 left ┐ ┌─✚ Dev ─── 14 left ┐│
│ │ ╱╱╱ hatched ╱╱╱╱   │ │                    │ │                    ││
│ │   Frozen 0:08      │ │                    │ │                    ││
│ └────────────────────┘ └────────────────────┘ └────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

### Results (TV; phone is the same stacked)

```
┌──────────────────────────────────────────────────────────────────┐
│   Priya wins                                         Round 2 of 3  │  display face
│                                                                    │
│   ┌───────────── Priya's grid (tiles stamp in, word by word) ──┐   │
│   │                                                            │   │
│   └────────────────────────────────────────────────────────────┘   │
│                                                                    │
│   Longest word  QUIZZED        Fastest draw  Leo, 0:14             │
│                                                                    │
│   ▲ Priya  3     ● Maya  2     ■ Leo  1     ◆ Sam  0               │  scoreboard, markers + names
└──────────────────────────────────────────────────────────────────┘
```

---

## 9. Review against the brief

I wrote a first pass, then asked of each choice "would I make this for any app?". What changed:

1. **Table color.** First pass: the existing near-black stone background with amber accents. That is
   the "dark app" default and flirts with the banned near-black-plus-one-accent look. Changed to a
   saturated bottle-green baize, which is what a real card table is, and the best backdrop for ivory
   pieces in daylight. I then pushed it bluer and deeper than poker-room green (`#0B6623`) so it reads
   as a home game table, not a casino app.
2. **DONE! glow.** First pass copied the current `animate-pulse` glow. A looping pulse is ambient
   decoration, not a response. Now the token pops once (spring) when it becomes available and then
   holds a strong, static marigold state.
3. **One radius.** First pass had "rounded-lg on everything". Now each object has its own radius
   (§3): tiles moulded, tokens chip-like, tray routed, toast a paper slip with near-square corners.
4. **One face for everything.** I tried Fraunces for the UI too; it made every label feel like a
   tile and diluted the tiles. Split into Fraunces (pieces) and Atkinson Hyperlegible (everything else).
5. **Toasts** were a rounded dark pill with a soft shadow: the SaaS default. Now a paper slip that
   drops onto the table with a slight rotation.
6. **Player identity** was color only. Added shape markers; panels gained a stitched border so a
   felt mat in a player color reads as an object, not a colored card.
7. **Room code** was big text. Now it's made of tiles, because the tiles are the hero.
8. **Disabled tokens** were "40% opacity", which reads as broken on a TV. Now a disabled token is
   pressed flat into the table (no thickness, no shadow): a shape change, not just a fade.
9. **Swap drop zone** was a dashed SaaS box. Now it's a token that shows a dashed "slot" when you
   pick up a tile (tap or drag) and lifts to receive the tile when you're over it. The slot is marigold and
   the sub-line says what to do ("Tap to swap Q"), so players find SWAP without reading the rules.

Choices kept on purpose: marigold as the single action color (warm on green, 9.9:1 with ink, a
classic game-token color), and the tile-face imprint on action tokens. The brief asks for one UI face
for *buttons*; DRAW!/SWAP/DONE! are game pieces rather than buttons, so they carry the tile face.
Regular buttons (Play again, Cancel) use the UI face.

---

## 10. Quality floor, and how the kit meets it

- Tile letters ≥ 20 px on phones: `Tile` clamps letter size to 20 px minimum. `TileGrid` (results, TV
  panels) is a picture of a grid, so its letters scale with the tile instead. TV text ≥ 32 px:
  `PlayerPanel` and `LobbyCode` type is fixed at ≥ 32 px (letters inside grids on TV panels are grid
  art auto-fitted to the panel, and are 28 px or larger at 6 players on 1080p).
- Never color alone: valid word = ink stamp bar; invalid = dashed underline + shake; selection =
  raised + ring; players = shape + name; toasts = glyph; frozen = hatching + label + icon.
- Visible keyboard focus: a 3 px marigold ring offset 3 px on every interactive primitive
  (`:focus-visible`).
- `prefers-reduced-motion`: see §5.
- 60 fps drag: the ghost moves by `transform` writes from a ref; state animations touch only
  `transform` and `opacity` (cast shadows live on a pseudo-element); textures are static backgrounds.
