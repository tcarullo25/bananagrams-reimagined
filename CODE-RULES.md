# Code rules

Every session (human or Claude) follows these when adding or changing code. They exist because the
code drifted into god-classes and copy-paste once already, and a cleanup (CLAUDE.md decision 51) pulled it
back. If a change can't follow a rule, say why in the commit message and in CLAUDE.md's decisions log.

`DESIGN.md` says *what* the game does, `DESIGN-SYSTEM.md` how it *looks*; this file says how the code
is *shaped*.

## 1. Where code goes

| Kind of code | Goes in | Never in |
|---|---|---|
| Game rules (what's legal, scoring, round flow) | `TileParty.Engine` | the server or client |
| Room rules (limits, settings validation, which mode) | `Rooms/RoomRules.cs` (pure, static) | `Room` methods, the hub |
| Engine → wire mapping | `Rooms/RoomDtos.cs` | inline in `Room` |
| Hub methods | one line each: hub call → room operation | logic of any kind |
| Client rules derived from server state | `client/src/lib/*.ts` (pure, unit tested) | components |
| Server event handling (toasts, sounds) | `hooks/roomEvents.ts`; toast text in `lib/messages.ts` | `useGameRoom`, components |
| Screens | `pages/` (routing, data, composition) | big inline sub-components |
| Reusable UI pieces | `components/` built from `client/src/design` | pages |

## 2. Size and responsibility

- **One reason to change per type or file.** If you'd describe it with "and", split it.
- **Soft limits:** C# class ~300 lines, React component ~200 lines, function ~40 lines. Past that,
  extract a collaborator (a class with its own state) or a sub-component. Don't just add regions.
- `Room` is a `partial` class split by concern (`Room.cs`, `.Lobby`, `.Round`, `.Bots`). Partials
  organise code; they don't make it smaller. State with its own rules belongs in its own class with private
  fields: see `PartyScoreboard`, `TvGridThrottle`, `RoomMembers`. Add new room features the same way.

## 3. Encapsulation

- **Keep state private and mutate it through methods that keep it valid.** No public setters on game
  state; engine state is `internal set`, changed by `Game`, the modes and `GameState`'s own transition
  methods.
- **Shared transitions live on the thing they change.** Modes call `state.EndRound(...)`, not a static
  helper elsewhere.
- **Tell, don't ask:** prefer `members.RequireVip(conn, message)` to each caller finding the member and
  comparing it to the VIP.
- **Expose read-only views:** `IReadOnlyList`, `IEnumerable`, records. Don't hand out the `List`.
- The engine stays pure (no I/O, no clock, seeded RNG) and never throws for invalid moves.

## 4. Don't repeat yourself (the third time)

- The second copy is a warning; **the third copy is a bug.** Extract it.
- Before writing UI, look in `client/src/design` and `components/` first: `Page`, `TextField`,
  `RoomOverlays`, `Segmented`, `Dialog`/`GameDialogs`, `Button`, `ActionToken`. Tailwind class strings
  repeated across files mean a component is missing.
- Player-facing strings for one concept live in one place (`lib/messages.ts`, `RoomRules` errors).

## 5. Pure logic first, then wiring

- Write rules as pure functions or records that take inputs and return outputs (`playRules`,
  `toRoomSettings`, `RoomRules.BuildEngineSettings`, `SolitaireScore.Compute`). Then the hook,
  component or room method only wires them up.
- Every pure module gets tests (xUnit or Vitest). If logic is hard to test, it's in the wrong place.
- React: derive values during render instead of syncing them with `useEffect` + `setState` (see the
  round-keyed rack order in `GameScreen`). Effects are for outside systems (sockets, timers, the DOM).

## 6. Refactors don't change behaviour

- A refactor commit changes structure only. Keep error messages, check order, event order and DTO shapes
  identical; check each moved branch against the original.
- Contracts: a change in `Contracts/Contracts.cs` is mirrored in `client/src/lib/contracts.ts` in the
  same commit.
- Keep the attributes tests and drag/drop rely on (`data-testid`, `data-drop`, `data-tile`,
  `data-letter`, button names); see CLAUDE.md.

## 7. UX organisation

- **Lead with the main choice.** A screen shows the one or two decisions most people make. Tuning goes
  behind a disclosure ("More options"), and anything only experts touch goes further back.
- Menus that open in place keep their state in the URL (`/?play=solo`), so the browser's Back button
  works and Back buttons return to the menu they came from.
- Name things in a friendly, upbeat way, using the game's terms (Go, Draw, Swap, Done, Pool, Rack,
  Grid).

## 8. Definition of done

1. `dotnet test`, `npm --prefix client test`, `npx tsc -b` and `npm --prefix client run e2e` (after
   `npm --prefix client run build`) all pass.
2. No new `oxlint` warnings in code you touched.
3. New files are added to the maps in CLAUDE.md; decisions go in its log.
4. No stray files (screenshots, scratch scripts) in the commit: check `git status` before committing.
