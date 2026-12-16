# CLAUDE.md

Working notes for Claude Code. `DESIGN.md` is the spec; this file summarizes it and records decisions. `CODE-RULES.md` is the
rule book for how code is shaped.

## Project in one paragraph

"Tile Party" (working title, avoid "banana"/"-grams") is a browser-based, real-time word-tile race.
Players build crossword-style grids from letter tiles. Modes: Solo, Classic Online, Party (TV, flagship),
Teams (shared grid per team), Co-op. Stack: .NET 10 engine + ASP.NET Core/SignalR server (authoritative,
in-memory), React + TypeScript + Vite client. Our terms: **Go, Draw, Swap, Done, Pool, Rack, Grid**:
never "Split / Peel / Dump / Bananas".

## Design system

Visual design lives in **`DESIGN-SYSTEM.md`** (palette, type, motion, wireframes) and `client/src/design/`.
Build new UI from those primitives; move existing screens over by following `MIGRATION.md`. When
restyling, keep the attributes the e2e tests and drag/drop rely on: `data-testid`, `data-drop`,
`data-tile`, `data-letter`, and the button names GO!, DRAW!, DONE!, SWAP, "Play again". If DONE! gets a
sub-line or busy state, give it `aria-label="DONE!"`.

## Code rules (mandatory)

**Read `CODE-RULES.md` before writing code and follow it.** It sets where code goes, size limits,
encapsulation, no third copies, pure logic before wiring, refactors that don't change behaviour, how
screens are organised, and the definition of done. A change that breaks a rule needs a reason in its
commit message and in the decisions log below.

## Ground rules (from DESIGN.md)

- One milestone at a time (DESIGN.md §12). Don't start the next until acceptance criteria pass.
- `TileParty.Engine` is pure: no I/O, no networking, no `DateTime.Now` (time is passed in), seeded RNG.
- Engine methods return result objects and never throw for invalid moves.
- Server is authoritative; clients send intents.
- When the spec is ambiguous, pick the simpler option and record it below.

## Branches

- `main`: default branch, always playable and green (all .NET, Vitest and Playwright tests pass).
- `claude/*`: work branches for individual sessions. Merge into `main` only when the full test suite
  passes; prefer a pull request so the other concurrent sessions see the change.

## Commands

See README.md for full setup. Quick reference (from the repo root):

```bash
dotnet test                                   # engine + server tests
npm --prefix client test                      # client unit tests (Vitest)
npm --prefix client run build                 # builds client into src/TileParty.Server/wwwroot
npm --prefix client run e2e                   # Playwright; starts its own server on :5199
dotnet run --project src/TileParty.Server     # server on :5080
npm --prefix client run dev                   # client dev server on :5173, proxies /hub to :5080
```

Requires the .NET 10 SDK and Node 22+. In cloud sessions with the preinstalled Playwright browser,
run e2e with `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`.

## Layout

```
src/TileParty.Engine/         pure rules library
src/TileParty.Server/         ASP.NET Core + SignalR (Hubs/, Rooms/, Contracts/, Dictionary/)
tests/TileParty.Engine.Tests/ xUnit (TestKit.cs has rigging helpers)
tests/TileParty.Server.Tests/ xUnit: Room with fake clock + SignalR end-to-end
client/                       React + TS + Vite + Tailwind; src/lib is the tested core; e2e/ is Playwright
client/src/design/            design system: tokens, primitives (Tile, Rack, Table, ActionToken, PlayerPanel…),
                              motion, sound, music, haptics, fonts. Spec: DESIGN-SYSTEM.md; adoption guide: MIGRATION.md;
                              live preview at /styleguide
RUNNING-IT.md                 keeping it running at $0 without help: checks, alerts, fixes
deploy/artifact-cleanup.json  Artifact Registry cleanup policy for Cloud Run deploys (keeps the latest 3 images)
.github/workflows/deploy.yml  push to main → all tests → Cloud Run deploy (once GCP_* repo variables are set)
deploy/setup-github-deploy.sh one-time Google setup for that (keyless: Workload Identity Federation)
data/enable1.txt              word list (public domain ENABLE)
data/blocklist.txt            family-filter blocklist (placeholder, empty)
data/themes.json              Theme Race themes: id, name, blurb, examples, hand-picked words (checked by a test)
```

### Server map

| File | What |
|---|---|
| `Hubs/GameHub.cs` | thin adapter: each hub call → a Room operation; `RoomException` → `HubException` |
| `Rooms/Room.cs` | one game: `Channel<Func<Task>>` single consumer, 250 ms ticker, outbox, public API. Partials: `Room.Lobby.cs` (join/leave/kick/settings/teams/pings), `Room.Round.cs` (rounds, actions, sync, snapshots), `Room.Bots.cs` (CPU loops) |
| `Rooms/RoomSize.cs` | pure: big groups (9–30 players): tile sets per 8 players, hand / pool limits and default pool, slower live updates |
| `Rooms/RoomRules.cs` | pure: player limits, settings validation → `GameSettings` (`BuildEngineSettings`), Solitaire `Normalize`, which `IGameMode` |
| `Rooms/RoomMembers.cs`, `RoomMember.cs` | who's in the room (VIP, teams, unique names) and what each connection was last sent |
| `Rooms/RoomDtos.cs`, `PartyScoreboard.cs`, `TvGridThrottle.cs` | engine → wire DTOs; Party points across rounds; 100 ms TV grid throttle (one per shared grid) |
| `Rooms/PlayerListSync.cs`, `SentGrid.cs` | what the room hears: big groups' `PlayerCounts`; each connection's grid as `GridPatched` changes |
| `Rooms/RoomManager.cs` | rooms by code, connection→room map, sweeper (30 min empty / 4 h max) |
| `Dictionary/ThemeCatalog.cs` | Theme Race themes from `data/themes.json` (built against the dictionary), `Resolve` (Surprise), `GET /api/themes` |
| `Leaderboard/LeaderboardStore.cs` | Solitaire scores: memory + JSON file (`LeaderboardPath`), `GET /api/leaderboard?period=week\|all` |
| `Contracts/Contracts.cs` | DTOs + event names. **Mirror changes in `client/src/lib/contracts.ts`.** |

### Client map

| File | What |
|---|---|
| `lib/board.ts` | optimistic board actions, rack ordering, word extraction |
| `lib/roomState.ts` | reducer: server state + pending actions |
| `lib/hub.ts` | typed SignalR wrapper |
| `hooks/useGameRoom.ts` | owns the connection, rejoins after reconnect, sends actions (`GameRoom` type) |
| `hooks/roomEvents.ts` | server → client event wiring (reducer + toasts/sound/haptics); toast text in `lib/messages.ts` |
| `lib/playRules.ts` | pure: DRAW!/DONE!, one-player, teammates' tiles left (unit tested) |
| `lib/roomSize.ts`, `components/TileSettings.tsx` | big groups: the server's `RoomSize` mirrored, TV `leaders` (top 8), `shortList` (results; `components/MoreRows.tsx`); hand / pool fields and the big-group note |
| `lib/setupSettings.ts` | setup model + `toRoomSettings`/`fromRoomSettings`, game kind race/theme/co-op (pure, unit tested) |
| `lib/theme.ts`, `components/Theme.tsx`, `components/ThemeSettings.tsx` | Theme Race: progress + gate (pure, unit tested); theme bar and results; theme picker |
| `components/FormFields.tsx` | setup-form fields (`Choices`, `RangeField`, `chip`) shared by `SettingsForm` and `ThemeSettings` |
| `components/Page.tsx` | `Page` layout, `TextField`, `RoomOverlays` (banner + toast); `Segmented` radio group |
| `components/Lobby.tsx`, `GameDialogs.tsx`, `TeamPings.tsx` | online lobby; swap / return-all / keys dialogs; team pings |
| `hooks/useTileInteraction.ts` | tap-to-place and drag/drop |
| `hooks/useTapTyping.ts`, `hooks/useUndo.ts` | phones: after a placement (or a tap on a square) tap tiles to type them in, pending-tile rule; Undo (last placed tile, `lastPlaced` in `lib/board.ts`) |
| `hooks/useWakeLock.ts` | keeps the screen on during a round and on the TV |
| `hooks/useMusic.ts`, `components/MusicButton.tsx` | background music during a round (kit's `music`, score in `design/musicScore.ts`); the on/off button |
| `components/CastButton.tsx`, `hooks/useCastToTv.ts`, `lib/cast.ts` | "Show on a TV": casts `/host?room=CODE` to a Chromecast (Presentation API) |
| `components/ZoomControls.tsx`, `lib/layout.ts` | zoom in / out / fit buttons on the grid; rack tile size (7 a row on a 390 px phone) |
| `lib/keyboard.ts`, `hooks/useKeyboardPlay.ts` | keyboard play: cursor logic (unit tested) and key wiring |
| `components/GridSurface.tsx` | pan / pinch / wheel zoom / double-tap recenter |
| `components/GameScreen.tsx` | the in-game screen shared by single player and online (results actions passed in) |
| `components/SettingsForm.tsx` | settings UI shared by setup and lobby; tuning sits behind "More options" |
| `pages/SoloPage.tsx`, `JoinPage.tsx`, `PlayPage.tsx` | single player; join/create; online lobby + game |
| `lib/assist.ts`, `hooks/useAssist.ts`, `components/CheckWordsButton.tsx` | Assist: loads `/api/words` once, finds cells in invalid words (live with Assist on); `checkGrid` + the grid's Check button check on demand |
| `pages/LeaderboardPage.tsx` | Solitaire leaderboard (this week / all time; `?me=<entryId>` highlights a game) |
| `pages/SettingsPage.tsx`, `HowToPlayPage.tsx`, `NotFoundPage.tsx` | device settings, rules walk-through, 404 |
| `pages/HostPage.tsx`, `components/TvView.tsx` | the TV: lobby (code, QR), live panels, results + `Scoreboard`; also the phone spectator view |
| `components/NewRoomButton.tsx` | the TV's "New room" (asks first; `CloseRoom`, then HostPage mounts a fresh room) and "End round" (`EndRound`) |

### Engine map

| File | What |
|---|---|
| `Primitives.cs` | `TileId`, `Tile`, `Cell`, `PlayerId`, `OwnerId` |
| `SeededRandom.cs` | xoshiro256** PRNG |
| `TileSetDefinition.cs` | Standard (144) and Double (288) sets |
| `TileBag.cs`, `Rack.cs`, `Grid.cs` | Pool, hand, placed tiles (40×40 bounding box limit, `Version`) |
| `WordList.cs` | `IWordList`, normalization, blocklist, house words (≤50) |
| `GridValidator.cs` | connectivity + maximal across/down runs |
| `GameSettings.cs` | hand size, tile set, Done penalty, freeze length |
| `GameState.cs` | all round state + `Fingerprint()` for determinism tests |
| `CoopMode.cs` | Co-op: one grid, shared pool, racks of 7 that refill (`AfterPlace`), timer, stars |
| `TeamsMode.cs` | Teams: owner = team number; Draw/Done need the whole team's racks empty |
| `IGameMode.cs`, `ClassicMode.cs` | mode rules: owners, participants, Draw / Swap / Done / Tick |
| `Game.cs` | façade: `Start`, place/move/return/`MoveTiles`, Draw, Swap, Done, `RemovePlayer`, `Tick`, `DrainEvents` |
| `GameEvents.cs`, `RoundResults.cs` | domain events and end-of-round results |
| `Theme.cs` | Theme Race: `Theme` (word set + plurals, `WordsOn`), `ThemeRule` (words needed, gate), checked by `Game` |
| `SolitaireMode.cs` | Solitaire (Classic for one, counts swaps / bad DONEs) and `SolitaireScore` (the leaderboard formula) |
| `Bots/BotBrain.cs` | CPU decision-making: `Decide(BotView) → BotDecision` (pure, seeded) |
| `Bots/BotTypes.cs` | `BotProfile` presets (word cap, randomness, repair effort, pacing), view, decisions |
| `Bots/BotLexicon.cs` | word list indexed by letter counts, shared per word list |

## Milestone status

- **M0 Engine: done.** 90 tests pass. Section 10 edge cases covered at engine level: 1–8, 14, 15,
  plus 9 and 10 using a test-only shared-grid mode (`SharedGridMode` in `TestKit.cs`) until real Teams
  mode lands in M4. Deferred: 11 (Co-op, M5), 12 and 13 (reconnect / TV rejoin, server-level, M2/M3).
- **M1 Server + Solo: built, needs real-device check.** Solo is fully playable end to end; Playwright
  covers it on emulated phone and desktop. The acceptance criterion asks for a real iPhone and Android
  phone: not done yet (needs the user).
- **CPU opponents ("Race the CPU"): done** (user chose to pull bots forward from Stretch and build them
  alongside M2). 1–3 CPUs, Easy/Medium/Hard, Classic rules. Engine tests prove each difficulty can win
  a full 2-player game alone; e2e races a Hard CPU from the landing page.
- **M2 Classic Online: done.** `/join` (name + code, or create) and `/play/:code` (lobby → round →
  results → next round). Acceptance met: `e2e/online.spec.ts` plays 4 phones through a full round to a
  winner with a mid-round page reload, plus kick and late-joiner tests.
- **Design kit migration: done.** Every screen uses `client/src/design` (MIGRATION.md followed;
  TileFace deleted). New UI must use the kit too.
- **M3 Party (TV) mode: built, needs a real party test.** `/host` creates a Party room for the TV;
  phones join by code/QR; panels show every grid live; scoreboard across rounds. `e2e/party.spec.ts`
  plays three rounds with a TV, two phones and a spectator, checking the scoreboard carries over. The
  acceptance criterion also asks for a real party (4+ phones and a TV): needs the user.
- **M4 Teams: done.** Teams is a room setting (`TeamCount` 0 or 2–4), usable with or without a TV.
  `e2e/teams.spec.ts` plays 2v2 on four phones to a team win and covers edge cases 9 and 10, pings and
  "Look here"; engine tests cover 9 and 10 with the real `TeamsMode` (`SharedGridMode` in TestKit is now
  redundant but harmless).
- **M5 Co-op: done.** A room setting (`Coop`), with or without a TV. `e2e/coop.spec.ts`: three players
  finish a Chill game together (3 stars); edge case 11 (timeout scoring) is an engine and server test.
- **M6 Polish: done** (no formal acceptance criteria). Assist, house words, long-press word moves,
  settings screen (sound / vibration / name), how-to-play walk-through, installable (manifest + icons),
  not-found page, landing copy.
- **Solitaire + leaderboard: done** (user request, 2026-12-04; decision 50). `e2e/solitaire.spec.ts`
  finishes games by tap and by keyboard (with a DRAW) and finds the score on `/leaderboard`.
- **Theme Race: done** (user request, 2026-12-09; decision 53). Engine tests show CPUs win themed races;
  `e2e/theme.spec.ts` covers the picker, an on-theme win, an off-theme wait and the online lobby.
- **Still needs the user:** real-device checks (M1: an iPhone and an Android phone; M3: a real party with
  4+ phones and a TV), and the one-time auto-deploy setup (HOSTING.md "Automatic deploys"; needs their Google account).

### Deferred (not forgotten)

- Haptics use `navigator.vibrate`: nothing on iOS (no web API for it).
- No service worker: the app is installable (manifest + icons) but needs the server to play anyway, and a
  service worker risks serving stale builds. Add one if offline Solo becomes a goal (§13 item 5).
- TV panels render `TileGrid` (DOM tiles); DESIGN.md §6.1 wants a canvas per panel. Fine at 8 players
  in testing; switch if a real TV struggles.
- Party "audience voting": stretch.

## Decisions log

1. **RNG:** own xoshiro256** (`SeededRandom`) instead of `System.Random`, whose seeded sequence is not
   guaranteed stable across .NET versions.
2. **Dictionary:** DESIGN.md names ENABLE2K; the readily available public-domain file is ENABLE (enable1,
   172,823 words), so `data/enable1.txt` is used. **It does not contain QI or ZA** (or other two-letter words
   added to later Scrabble lists). See open question A.
3. **Invalid Done is accepted, not rejected:** there's nothing to roll back, so `Done` returns success with
   `Penalty = Frozen | Eliminated` and the `Validation`. Hosts must check `Penalty`.
4. **Party freeze** blocks *all* of that player's actions until it expires (`Frozen`). After it expires,
   Done stays blocked (`GridUnchanged`) until their grid's `Version` changes.
5. **Swap** draws 3 first, then returns the tile, so the player never gets the same tile straight back.
   Grid tiles can be swapped as well as rack tiles (§3.4 says "rack or grid tile").
6. **Draw** deals 1 tile to every active player in join order. Participants = active (not eliminated,
   not removed) players.
7. **Strict penalty:** eliminated player's rack + grid return to the pool; play continues. If no active
   players remain, the round ends with no winner. Same for `RemovePlayer`.
8. **Leaving a shared grid** (Teams/Co-op): the leaver's rack returns to the pool; the grid stays with
   remaining active teammates.
9. **Results:** "longest word" = longest dictionary word on any grid (ties: alphabetical, then lowest owner).
   "Fastest Draw" = shortest gap between a Draw and the previous Draw (or Go).
10. **Throwing:** the engine throws only for bad configuration (`GameSettings.Validate`, duplicate player
    ids), never for moves. `Game` is not thread-safe: the room's single command consumer serializes calls.
11. **Test rigging:** `InternalsVisibleTo` exposes `TileBag.TakeLetter` to tests for setting exact racks.

12. **Solo invalid Done** is rejected with the bad words, no penalty (nobody to race).
13. **Solo hand size** 11–30 is enforced by the server; the engine allows 7–30 for all modes.
14. **Test tile sets** (`TileParty:AllowTestTiles`, `RoomSettingsDto.TestTiles`): deal the exact set to
    make games solvable in tests. Off by default; e2e and server tests turn it on.
15. **Room creation:** `CreateRoom` returns only `{ code }`; the creator then calls `JoinRoom`, which
    returns `{ playerToken, playerId }`. (§8.5 had CreateRoom return a token; separating them lets a TV
    create a room without being a player.) Non-Solo modes are refused until M2.
16. **Grid updates** send the owner's whole grid (`GridChanged`) instead of `GridPatched` diffs. Fine for
    one viewer; revisit for TV fan-out in M3. (Superseded for phones by decision 74: `GridPatched` after the first.)
17. **Optimistic UI:** the server sends `RackChanged` / `GridChanged` *before* `ActionAck` /
    `ActionRejected`. The client shows server state + still-pending actions; dropping a pending action on
    reject is the rollback.
18. **Rack wraps onto rows** instead of scrolling sideways (§7.2 said scroll): sideways scrolling fights
    with dragging tiles on touch screens.
19. **Tapping an occupied cell** selects that tile instead of trying to place onto it.
20. **Grid zoom** goes down to 0.4× for an overview, so grid letters can drop under 20 px when zoomed
    out. Rack letters are always ≥ 20 px.
21. **One SignalR connection per page mount** (StrictMode-safe); after an automatic reconnect the client
    re-sends `JoinRoom` with its stored token.

22. **Bots are pulled forward** from Stretch (user's decision, 2026-12-02): DESIGN.md lists AI bots as a
    v1 non-goal; that no longer holds for single player.
23. **Bot architecture:** a CPU is a room member with no connection. Its loop runs off the room's
    command queue: snapshot its own `BotView` (own rack + grid + public counts only), think on the
    thread pool, then send ordinary actions back through the queue, paced like a person. The engine
    re-validates everything, so a bot can't break rules a human couldn't.
24. **Bot strategy:** lay a word across/along an existing run (or an opening word), checking only the
    lines touched; when stuck, lift a loose word and rebuild around the leftovers, then full rebuild
    (≤ 40 tiles), then swap the most awkward tile; otherwise wait. It never presses DONE on an invalid
    grid.
25. **Bot difficulty presets** (`BotProfile.For`): Easy words ≤ 5 letters, picks among top 6; Medium ≤ 7,
    top 3; Hard ≤ 12, always best, more repair effort. Measured real-speed time to first Draw:
    Easy ~214 s, Medium ~128 s, Hard ~59 s. Tune via the profile pauses or `TileParty:BotSpeedMultiplier`.
26. **Bot CPU cost** (measured): typical decision 15–50 ms, worst rare repair < 1 s, all off the room
    queue. Fine for v1; revisit if CPU rooms dominate the 200-room target.
27. **CPU games use `GameModeKind.Classic`** with `CpuOpponents` 1–3; the human is VIP and can start
    alone. Rooms count as empty when only CPUs remain. New `PlayersChanged` event pushes live
    rack/grid counts (also needed for M2).
28. **Single player screen** offers "Beat the clock" (Solo) or "Race the CPU"; the primary button is
    DRAW! while the pool covers every player, otherwise DONE! (§3.4).

29. **Keyboard play** (user request): crossword-style cursor (type to place and advance, stepping
    through letters already there; Backspace deletes like a text editor: the tile under the cursor,
    else the one before it, typed or not (user preference); Delete is an alias; arrows (an arrow across the current direction turns the cursor first,
    crossword-app style), clicking a cell infers direction from its neighbors (`inferDirection`), Space flips direction, Enter = DRAW!/DONE!, Shift+letter = swap, ? = help).
    On by default when `(pointer: fine)`, otherwise after the first key press. Mouse double-click no
    longer recenters (touch double-tap still does) so clicking a cell twice can flip direction.
30. **Shortest word** (user request): a game rule, `GameSettings.MinWordLength` 2 or 3, applied to
    every across/down run, crossings included, and to CPUs. Engine default 2 (DESIGN.md); the room
    default is **3** (`RoomSettingsDto.MinWordLength`). 4 was tried and dropped: even a Hard CPU
    couldn't finish a game. Implemented as `WordList.WithMinLength`, so validation needs no changes.
31. **Rack count** is a big "N tiles left" badge; at zero it reads "✓ All placed · press DRAW!/DONE!".
32. **Shipping:** the user pulls `main` to try changes, so every tested change is pushed to both the
    work branch and `main` (fast-forward).

33. **Custom tile counts** (user request): `RoomSettingsDto.HandSize` (7–30; Solo 11–30) and `PoolSize`
    (tiles left after dealing; at most 144 − hand × players, so a game never exceeds the real 144-tile set
    and no letter ever exceeds its standard count, e.g. at most 2 Qs: user requirement). With a pool size, the server builds
    `TileSetDefinition.Standard.Scaled(hand × players + pool)`: same letter mix (largest remainder),
    every letter kept at 52+ tiles. Omitting `PoolSize` keeps the standard 144 set. Setup screen: tiles
    slider for both modes, pool slider for CPU races (and the M2 lobby).

34. **Rack order** (user request): A→Z by default, and new tiles slot into place (`displayRack`). Shuffle
    switches to a custom order (new tiles appended); A→Z switches back.

35. **Online rooms (M2):** the VIP edits settings live in the lobby (every change is an
    `UpdateSettings`; others see them read-only) and between rounds ("Change settings" on results). The VIP
    can remove players (`Kick`; a removed human sees "You were removed" and may rejoin with the code;
    removing a CPU lowers the CPU count). The VIP passes to the next human if they leave. Duplicate names
    get " 2", " 3". Late joiners and anyone disconnected when a round starts sit it out and are dealt in
    next round. A pool that no longer fits 144 tiles after more people join is shrunk at round start.
    Game actions are limited to 20/s per connection (`HubRateLimiter`).
36. **Names** are remembered in localStorage (`tileparty:name`); `/play/:code` without a name redirects to
    `/join/:code`.

37. **Design kit adoption:** the rack keeps the user's big "N tiles left" badge (marigold) instead of the
    kit's small count. CPU players show a `PlayerMarker` shape plus a "CPU" label (no emoji). The ghost tile
    moves via `TileGhost.moveTo` from pointermove (no per-frame React render). Refused moves shake the tile
    (`RoomState.shake`). Tall pages use `justify-center-safe` so their tops stay reachable on phones.
38. **CPU endgame:** when stuck and the pool is under 3 (no swap), repair gets 4× effort and may lift two
    loose words at once. Before this a Hard CPU could wait forever on a lone Z under the 3-letter rule
    (seed 11, now a regression test). 40/40 probe games finish; worst decision ~1.8 s, off the room queue.

39. **Party (M3):** `GameModeKind.Party` = Classic rules + TV + points. The TV joins as `RoomRole.Host`
    (not a player; first phone is VIP; the TV has no controls). TV and spectators get every grid in their
    snapshot plus `TvGrid` updates (whole grid per player, ≤ 1 per 100 ms per player, caught up by the
    250 ms tick), instead of §8.5's `GridPatched` diffs: simpler and well within the 300 ms target.
    Scoring §3.6: winner +3, +1 for each other active player with ≤ 5 tiles left; first to
    `PointsToWin` (5–30, default 10) wins the match; the next round starts a new match. Family filter on
    by default for rooms created by `/host`. "Just watch" on /join (or joining a full room) = spectator
    with the TV view. Phones get "Look at the TV!" in the lobby and on others' Draws.
40. **TV sound** starts after someone presses a key or clicks on the TV (browsers block autoplay); the speaker button mutes it. (Sound was off by default until decision 62.)

41. **Teams (M4)** is a setting, not a mode: `RoomSettingsDto.TeamCount` 0/2/3/4 in Classic or Party
    rooms. Turning it on balances players; the VIP moves players (`SetTeam`) or shuffles
    (`BalanceTeams`); late joiners go to the smallest team; a round needs players on ≥ 2 teams.
    Engine `TeamsMode`: Swap from your own rack only; Party freeze freezes only the presser; Strict
    puts the whole team out. Results name the team ("Team 1 (Maya & Leo)"); Party points go to every
    member (+3 for the winning team; +1 if the team has ≤ 5 tiles left between them). CPUs can play on
    teams (decision 48). Pings: NeedVowel / NeedConsonant / Stuck /
    LookHere(cell), to teammates only, rate-limited with game actions. The TV shows one panel per team.

42. **Co-op (M5)** is a setting (`RoomSettingsDto.Coop`) in Classic or Party rooms; no teams, CPUs or
    Party points with it. Presets (`CoopPreset`): Chill 30 + 8/player tiles, 7 min, family filter;
    Normal 40 + 10/player, 5 min, family filter (the design's default); Spicy 50 + 12/player, 4 min, any
    words; pools capped at 144; `CoopMinutes` overrides the timer (2–10). Swap is **1 for 1** (keeps the
    total fixed). DONE needs the pool and every rack empty; an invalid DONE is just rejected. On
    timeout only the largest connected group of tiles outside invalid words counts (edge case 11).
    Stars: ★ half+ of the tiles counted, ★ everything placed in a valid grid, ★ a minute or more left.
    New `IGameMode.AfterPlace` hook (rack refill).

43. **Assist** (room setting, off by default; also in single player): the client fetches `/api/words`
    (the standard list, gzipped by response compression, cached a day) and marks tiles in invalid words
    with the kit's dashed underline (`Tile word="invalid"`), respecting the shortest-word rule and house
    words. It doesn't apply the family filter, so a filtered word may look fine until the server says no.
44. **House words:** `RoomSettingsDto.HouseWords`, up to 50, A–Z 2–15 letters, entered by the VIP in the
    lobby; the server adds them with `WordList.WithHouseWords`. CPUs don't use them.
45. **Long-press** (450 ms, no movement) on a placed tile selects its word (across if it has one, else
    down); tap or drag to a cell moves the word so the pressed tile lands there (`MoveTiles`), tap or
    drag to the rack returns it. A word can't be dropped on SWAP.
46. **Settings screen** is per device: name, sound and music (on by default since decisions 60 and 62), vibration (on by default), stored by
    the design kit in localStorage.

47. **Two-letter supplement** (resolves open question A): `data/supplement.txt` adds QI, ZA, KI, OI, FE, DA,
    GI, PO, EW, OK, the two-letter words later US lists added that ENABLE lacks (CH is Collins-only, so
    left out). Loaded with ENABLE by `WordListProvider`, so the server, CPUs and Assist all accept them.

48. **CPUs on teams:** a CPU on a shared grid lays each word in one action (`BotRunner.PlaceChecked`),
    applied only if every word it touches is valid on the grid *now*, so it never leaves a half-laid or
    clashing word. Rearrangements on shared grids must leave the whole grid valid (`RearrangeChecked`).
    With a human teammate (`BotView.SharedGrid`) a CPU only adds words: no rearranging, no swaps from a
    half-built grid, no DRAW/DONE while the grid is invalid (the human is probably mid-word). All-CPU teams
    may rearrange. Also: when a big rack's search budget runs out on long words, the brain retries with
    words of ≤ 5 letters before swapping (a CPU stuck with 36 tiles was swapping itself ever deeper).

49. **Deploy:** multi-stage `Dockerfile` (node builds the client into the server's wwwroot → dotnet
    publish → aspnet runtime, port 8080, non-root `app` user; data files publish via
    `CopyToPublishDirectory`). (Superseded by decision 57: `fly.toml` was removed.) `fly.toml`: one always-on machine (`auto_stop_machines = "off"`,
    `min_machines_running = 1`) because rooms are in memory; health check `/healthz`. Image tested here by
    building, running and playing a CPU game against it. In this cloud sandbox `docker build` needs the
    proxy and CA added (a scratch copy of the Dockerfile did that); the committed one needs nothing.

50. **Solitaire** (user request): `GameModeKind.Solitaire`, a one-player room with fixed rules (Standard 144,
    hand 21, shortest word 3, no Assist / house words / filter; `Room.Normalize`) so scores compare. Engine
    `SolitaireMode` = Classic for one player: DRAW one tile, DONE when the pool is empty; an invalid DONE is
    rejected (no freeze) but counted once per grid version. The server scores it (clients never send a
    score) with one formula, `SolitaireScore`: `speed × (1 + 0.25 × (avg word length − 3)) − 100·swaps −
    50·badDones`, speed = `3000 × 6 min / (t + 6 min)`. Multiplicative so word quality matters at any pace.
    Leaderboard: no accounts, name typed on the setup screen; kept in memory and saved to a JSON file
    (`TileParty:LeaderboardPath`; best 500 plus everything from the last 7 days); "This week" = rolling 7
    days. Random deals, not a daily seed (simpler; a Daily Solitaire is a possible follow-up). Test-tile games
    are ranked too (only possible with `AllowTestTiles`). `RoomSettingsDto.TestSeed` (test-only) fixes the
    deal so a test knows the pool tile. The results overlay now scrolls to the top after the primary
    button's autoFocus, so titles and scores show first in every mode.

51. **Code makeover** (user request, 2026-12-04, no behaviour change): `Room` split into partials plus
    `RoomRules`, `RoomMembers`, `RoomDtos`, `PartyScoreboard`, `TvGridThrottle`; `GameState` owns round
    transitions (`EndRound`, `ReturnAllTilesToPool`, `EndIfNoActivePlayers`). Client: event wiring, play rules
    and the setup model moved out of components; shared `Page`/`TextField`/`RoomOverlays`/`Segmented`.
52. **Home is two choices** (user request): "Play solo" / "Play with friends", each opening its list of ways to
    play; the open list is `/?play=solo|friends` so Back closes it, and /solo and /join's Back return there.
    Setup forms show the shaping choices first and the rest behind "More options" (open for non-VIP viewers).

53. **Theme Race** (user request): a mode where a grid needs N distinct theme words (`ThemeRule`, 1–5, default
    3) to DONE, or to DRAW and DONE (`ThemeGate`). It's shown as its own mode (home menus, the lobby's Game
    chooser Race | Theme | Co-op) but is a room setting (`RoomSettingsDto.Theme`, like Co-op), so CPUs,
    online, Teams and the TV all work with it; not with Co-op or Solitaire. Falling short is a plain
    rejection (`ThemeWordsShort`), never a penalty: the count is on screen. A theme is a fixed word set:
    the hand-picked list in `data/themes.json` (3+ letters, all in the dictionary) plus +S/+ES forms in the
    dictionary, so engine, CPUs and phones agree with one lookup; each word counts once. The round's theme
    and full list go out in `GameDto.Theme`; "surprise" picks a different theme each round. CPUs search a
    small theme lexicon first while short, keep theme words through repairs, and when stuck lift more
    non-theme words each time, then swap. Lists are curated by hand for now; next step (agreed with the
    user): a script that drafts lists from WordNet and Wiktionary categories for review. Vector similarity
    and AI-written custom themes were discussed and set aside for now.

54. **Bug pass** (user request, 2026-12-10): the VIP is the first *connected* human player (the first human
    while nobody is connected), so a VIP who closes the tab no longer locks the room; it returns to them on
    reconnect. New `PoolChanged` event (pool count changed with no Draw/Swap, e.g. Co-op refills). Co-op also
    tops racks up on each tick, so a leaver's returned tiles reach a player whose rack is already empty.
    JoinRoom again on the same connection returns the same member. CPUs that are out of the round stop
    thinking. Phones show "You're out of this round" after a Strict elimination or a long disconnect.
    Follow-up (user's choice): between rounds, human players away longer than `ReconnectGrace` (60 s) leave
    the room (the TV and spectators stay: no seat), so the room ticks in the lobby too. A CPU whose decision
    throws logs it and keeps playing. The sweeper sends `RoomClosed` before closing a room; phones and the
    TV say so. Enter explains what DRAW!/DONE! waits for; the lobby's GO! counts only connected players.
55. **Design pass** (user request, 2026-12-10): no emoji in the UI; the kit's `Icon` gained cpu, phone, tv,
    trophy and sparkle (DESIGN-SYSTEM.md §7). "Single player" is titled "Play solo" to match home. Quitting
    mid-round asks first (`QuitDialog`). In game, toasts land at the top of the grid instead of over the
    opponents; on the TV they drop at the bottom instead of over panel names. `TileGrid` letters scale with
    the tile (grid art, not the 20 px floor, which spilled past small tiles). The TV lobby, panels and
    slips scale down below 700 px for phone spectators; the TV lobby groups players by team. Guests see
    "Waiting for the VIP" above the read-only settings. The action tokens stop at 42 rem on wide screens.

56. **Easier on phones** (user request, 2026-12-10: "keep in mind mobile users"). **Tap-to-type:** on touch
    screens, tapping an empty square with nothing selected puts the crossword cursor there (the keyboard
    cursor, decision 29); tapping rack tiles then types them in and advances. Tap the square again to turn;
    dragging or tapping the rack's empty space ends it. Select-then-place and drag work as before, and mouse
    users are unchanged. **Undo** tray button: returns the newest placed tile still on the grid (Backspace
    while tap-typing). **Zoom buttons** (in, out, fit) on the grid for players who can't pinch. Rack tiles
    are 44 px where that fits 7 a row (never smaller), so 21 tiles take 3 rows, not 4. **Wake lock** keeps the
    screen on during a round and on the TV. Error toasts stay 4.5 s. The "Keys" tray button is hidden on
    touch screens. How to play is seven one-idea steps: goal, grid rule, placing, fixing, DRAW, SWAP, DONE (each fits a phone screen; the other modes and keyboard note show on the last step only).

57. **Hosting: Google Cloud Run** (user's decision, 2026-12-10; resolves DESIGN.md §13 item 4). The user wants $0:
    Fly.io (~$3/mo) was rejected, and Render's free hours are taken by their mah-jongg app. Deploy is
    `gcloud run deploy --source .` with `--max-instances 1` (rooms in memory), `--min-instances 0` (sleeps when
    idle: free), `--concurrency 1000`, `--timeout 3600` (Cloud Run's max; SignalR reconnects and rejoins).
    `fly.toml` removed. Because Cloud Run bills while any socket is open, the client lets go of idle
    connections (`useGameRoom`'s `park`, status `idle`): on `RoomClosed`, and after an automatic reconnect when
    the tab isn't in a room. A forgotten tab therefore costs at most the 4 h room limit. The leaderboard file
    resets when the instance shuts down (no disk); persisting it is a possible follow-up. See HOSTING.md.
58. **Show on a TV** (user request): Chrome's Presentation API (`PresentationRequest`, the API behind the Cast
    menu) casts `/host?room=CODE` to a Chromecast or Google TV. Chrome renders the page itself and streams
    it ("1-UA"), so there is no Cast SDK or registered receiver app. `/host?room=CODE` joins that room as the TV
    instead of creating one. The button shows in the phone lobby (any room) and as an icon in the TV header,
    only when Chrome reports a device (or can't tell) and on https/localhost; never on the cast page itself
    (`navigator.presentation.receiver`). Closing Chrome's picker is silent. Tested with a stand-in API
    (`e2e/cast.spec.ts`) and real headless Chrome (no devices → hidden); not yet on a real Chromecast.
59. **Tap-to-type starts itself** (user feedback: "how do people know about it without reading the
    instructions"). Placing a rack tile by tap (tile, then square) puts the cursor after it, along the word it
    joins (`continueAfter`: beside a tile → across, above/below → down, else the cursor's direction, across at
    first), so the next rack taps spell on. On PC a click-placement moves the keyboard cursor the same way.
    The old habit (tile, square, tile, square) must still land each tile where aimed: the first tile typed
    after a placement is *pending*; tapping an empty square moves it there, tapping its own square keeps it,
    tapping the rack takes it back, SWAP swaps it; a second tile typed in a row commits. The grid doesn't pan
    for the cursor until then (panning moved the board under the next tap). Hint: "Tap tiles to keep spelling.
    Tap the yellow square to turn."

60. **Music** (user request, 2026-12-10; "rather not make it too complex" because of hosting): synthesized in
    the browser like the sound effects (`design/music.ts`, score in `design/musicScore.ts`), so no files and
    no server cost. On by default (user request; first shipped off), its own switch (Settings, a note button in the game's top bar and the TV
    header). Plays only during a round, pauses when the tab is hidden. In Party rooms only the TV plays it
    (phones would clash with it and each other); phone spectators don't.
    Notes are booked 0.6 s ahead on the audio clock (was 0.15 s): a DRAW re-renders the board and stalled the
    scheduler 100–250 ms on slow phones, so the beat stumbled on every DRAW (user report, 2026-12-12).
61. **Holding a tile lights up where it can go** (user request, 2026-12-11: "when you're holding on to a letter
    highlight swap"). A tile picked up by a tap or a drag lights SWAP (marigold dashed ring, "Tap to swap E" /
    "Drop here to swap"), but only when SWAP would take it: one tile (not a word), pool ≥ 3 (Co-op ≥ 1), and on
    a shared grid only from your own rack. A held grid tile or word also rings the rack ("Tap here to put
    back"). Rules are pure (`heldTile`, `heldTargets` in `lib/playRules.ts`). A tile typed in by tap-to-type
    (decision 59) doesn't light SWAP: that would flash after nearly every placement. Bug fixed on the way:
    `ActionBar`'s `data-drop="swap"` (for drag/drop) overwrote `ActionToken`'s `data-drop` styling hook, so the
    drag highlight never showed; the token's hook is now `data-zone`. Same idea: a greyed-out DRAW!/DONE! is
    `aria-disabled` rather than `disabled`, so tapping it explains what it waits for ("Place all your tiles
    first.", the Enter key's message); it stays truly disabled while "Checking".
62. **More sound effects, on by default** (user request, 2026-12-10, "spice it up"): sound effects default on
    like the music. New sounds: GO! at round start, a win fanfare or a friendly "aww" at the end
    (`roundEndSound` in `lib/playRules.ts`: you/your team/Co-op completed; the TV cheers any win), SWAP, frozen,
    team ping, and a tick when a tile goes back to the rack. Events trigger them in `hooks/roomEvents.ts`.

63. **Tap-to-type fixes** (user feedback, 2026-12-11: "don't think it works well"; found by recording it on an
    emulated phone with real touch taps). (a) The browser's click for a tile tap lands on whatever the layout
    moved under the finger: a typed tile that empties a rack row shrinks the tray, and the click hit **Undo**
    (the tile came straight back) or the rack's empty space (typing stopped, the pending tile went back).
    `useTileInteraction` now swallows that one click (`swallowNextClick`), and a rack-space tap must also start
    on empty space. (b) While spelling, tapping a placed tile spells on from it (`spellFrom`: first empty cell
    after it, crossing its word; tap again to turn) instead of picking it up; long press and drag still pick
    tiles up, and the pending tile's own square still keeps it (decision 59). (c) Undo while spelling takes back
    the newest tile (as everywhere else) and puts the cursor on its square, instead of Backspace, which could
    just move the cursor onto an empty square. The hint and How to play mention tapping a grid letter.
64. **Removing players asks first, and works mid-round** (user request, 2026-12-11): the lobby's remove button
    opens a `RemovePlayerDialog` ("Remove Sam?"). During a round the VIP taps an opponent's card in the
    `OpponentStrip` to get the same dialog (no extra button, so no clutter; the cards are buttons only for the
    VIP). The server already allowed it: the player's tiles go back to the pool and the round goes on. A
    removed player can still rejoin with the code (no ban list, per decision 35).
65. **Check words on demand** (user request, 2026-12-12): a "Check" button in the grid's bottom-left corner (the zoom
    buttons hold the right; the rack tray was full on a 360 px phone) checks the grid without pressing DRAW!/DONE!.
    It reuses Assist's word list: bad words get Assist's dashed underline until the grid changes, and a toast
    worded like a refused DONE! names them (then loose tiles, else "All words look good!"). Purely client-side, no
    penalty, any mode except Solitaire (its scores compare only if nobody gets help); hidden while Assist is on
    (redundant). Like Assist it doesn't apply the family filter.

66. **Auto deploy** (user's choice, 2026-12-12, over a deploy button): `.github/workflows/deploy.yml` tests then
    deploys every push to `main`, so pushing to `main` (decision 32) now restarts the live server and ends games
    in progress. Keyless auth (Workload Identity Federation, trusted for this repo's `main` only); the deploy
    account has only the roles `run deploy --source` needs. Skips the deploy until `GCP_WORKLOAD_IDENTITY_PROVIDER`
    and `GCP_SERVICE_ACCOUNT` repo variables exist. See HOSTING.md "Automatic deploys".
67. **Empty rooms stop; the TV can start over** (user report, 2026-12-12: left a TV game and two CPUs played on, and
    /host kept rejoining it). The TV counts as someone connected, so such a room never looked empty. (a) A round that
    no human player is still in (left, removed, or away past `ReconnectGrace`) ends with no winner: the CPUs are taken
    out too (`EndIfOnlyCpusLeft`). A reload within the grace keeps the round going. (b) The TV header has **New room**
    (with a confirm): the hub's `CloseRoom`, allowed only for a `Host` member, sends `RoomClosed` to everyone, removes
    the room, and `/host` sets up a fresh one. It isn't offered on a cast tab (`/host?room=`), whose room is a phone's.
    The "Room closed" screen on the TV also offers New room. Phones still have no "end the round" button (not asked for).
68. **Bug sweep: rooms left behind** (user request, 2026-12-12, after decision 67 slipped past earlier sweeps; this one
    went by situation: who leaves, reconnects or restarts, in which phase). (a) **Server restarts** (every deploy, decision
    66) lose every room, but pages stayed on the old game, silently: a failed rejoin after a reconnect now shows "Room
    closed" with the reason (the TV offers New room; single player returns to setup). (b) **One-player rooms** (Solo,
    Solitaire) no longer drop a player who's away past `ReconnectGrace`: a phone put down for a minute lost its game;
    nobody else is waiting, and the sweeper still closes the room after 30 minutes away. (c) **CPU names** skip names
    already in the room. (d) **In-round confirmations** (swap, return all, quit) close when the round ends; they stayed
    over the results and could reopen next round. (e) **Coming back to the tab** (user report: Safari in the background)
    reconnects at once (`visibilitychange` / `online` in `useGameRoom`): before, a phone waited out SignalR's retry
    timer, or after a minute away gave up for good ("Refresh to retry"). (f) A rejoin after a reconnect saves the token
    it gets back, so a player dropped for being away doesn't come back as a new copy on every later reconnect.
    (g) **Out of the round** (away too long, or Strict): no rack, DRAW!/SWAP or team pings (it read "✓ All placed"), and the
    TV says "Out this round" for a player who is back watching, not "Left the game". (h) **Design kit colors** are written
    out instead of `color-mix()` (Chrome 111 / Safari 16.2): an older TV browser dropped them, so dialogs and toasts were
    see-through. A script played friends rooms through long and short network drops (lobby, round, results; online, Party
    with TV and spectator, Teams, Co-op, a kick while offline): all came back on their own. Checked and fine: the browser console over the whole e2e suite, VIP
    hand-off, kicks, the leaderboard store's locking, Surprise themes.
69. **End round on the TV** (user request, 2026-12-12): during a round the TV header has End round (asks first). The hub's
    `EndRound`, allowed only for a `Host` member, ends it with no winner (`Game.EndRound`) and no Party points; everyone stays
    and the VIP starts the next round as usual.
70. **Older TV browsers** (user's TV: Samsung, whose browser is an older Chrome; it handles `@layer`, so Chrome 99+). Vite
    builds for `chrome99 / safari15 / firefox100` (`build.target` and `cssTarget`), which lowers newer CSS syntax such as
    range media queries; `justify-center-safe` always comes with `justify-center` (`safe center` is Chrome 115). With
    decision 68 (h) for `color-mix()`, nothing in the built CSS or the client's APIs needs more than that, except guarded
    extras (wake lock, share, cast). New CSS or APIs past Chrome 99 need a fallback.
71. **An idle TV lets the server sleep** (user concern, 2026-12-12: Cloud Run's free tier is roughly 50 hours of open
    connections a month). A room where only a TV or spectators have been connected for `WatchersOnlyLifetime` (10 min)
    is closed by the sweeper; the TV shows "Room closed" (nobody has played for a while) with New room, and lets go of
    its connection. Rooms with nobody connected keep the 30-minute rule (no socket, no cost), so a locked phone's Solo
    game is unaffected. A TV waiting 10 minutes before anyone joins closes too: press New room. Also (user request,
    "don't want to approach any cost"): a room no person has done anything in for `IdleRoomLifetime` (30 min; joins,
    moves, settings count, CPUs don't: `Room.LastHumanActivity`) closes even with screens connected, and a tab hidden for
    5 minutes lets go of its connection unless it's mid-round (desktop browsers keep background sockets open), then
    reconnects when shown. A CPU stuck-check (45 games, Easy/Medium/Hard, 3-letter minimum) found none stuck.
72. **Deploys skip when the app didn't change** (user request: keep costs down). The deploy job compares the pushed
    commit with the live one (`commit-sha` label set by `--update-labels`) and skips the build when nothing that goes
    into the image changed (docs, tests, e2e). A missing or unknown label deploys; running the workflow by hand always
    deploys. Source uploads are under 1 MB, so no `.gcloudignore`.

73. **Up to 30 players** (user request, 2026-12-12; was 8). Same rules, sizes that follow the group (`RoomSize`, mirrored
    in `lib/roomSize.ts`): one standard set per 8 players (9–16 → 288 tiles, 17–24 → 432, 25–30 → 576), so the
    "at most 2 Qs" rule (decision 33) becomes 2 per set. Hands still default by player count (11 from 7 players up); a
    big group's default pool is about 7 DRAWs (`players × 7`), not every tile left, so rounds don't drag. The VIP can
    still change both (user: "ability to customize, lock it when needed"): the sliders top out at what the tiles can
    deal (e.g. 18 each for 8 players, 19 for 30), and at round start a hand or pool that no longer fits is shrunk. Big
    groups see their sizes up front ("Big group of 12: 11 tiles each…") and from 12 players the Teams choice suggests
    teams. **TV** (user's idea): the 8 players with the fewest tiles left get panels (ties keep their panel, so they
    don't flicker; panels stay in seat order) and everyone else is a chip list, fewest tiles first; the lobby shows
    chips instead of mats past 8. Phones list a big group's opponents by tiles left. **Cost:** big groups get
    PlayersChanged at most every 2 s and TV grids every 1 s (100 ms otherwise). (Measured afterwards: still ~300 MB a
    30-player hour, against a free 1 GiB a month; decision 74 cut it.) Player colors repeat after 8 (the kit has 8);
    names tell them apart.
74. **Big-group regression pass** (user request, 2026-12-12: "scout bugs and regression", keep it $0). Played 30-player
    Race, Teams (4), Co-op and Theme rooms with a TV, a spectator, a late joiner and a mid-round reconnect, measuring
    what each connection receives. Fixes: (a) **Traffic.** A big group's live counts go out as `PlayerCounts` (flat
    `[id, rack, grid, …]` for changed players only; `PlayerListSync`) unless something else changed (then
    `PlayersChanged`): ~9 → ~1 MB an hour per phone. Grids go out as `GridPatched` (tiles placed or moved, ids
    removed; `SentGrid`, per connection, any room size) after the first `GridChanged` or snapshot; a mid-round
    snapshot resets the baseline (`MarkSent`). In a big group a shared grid reaches teammates at most every second
    (`BigGroupGridInterval`); the mover hears at once. The TV and snapshots get each shared grid once (under its first
    player's id, `RoomDtos.GridHolders`; the TV finds it by any member, `gridOf`), not once per teammate. A 30-player
    Co-op phone went from ~25 to ~1 MB an hour, its TV from ~140 to ~10. (See (f) for the room total.)
    (b) **Static files** (found on the way, older than big groups): .NET serves .js as `text/javascript`, which the
    compression list lacked, so the 490 KB bundle went out raw; now ~150 KB (Brotli/gzip at Optimal), and hashed
    `/assets` files are cached a year (`immutable`). (c) **Results** cut long lists (`shortList`, `MoreRows`): the TV
    shows 10 rows (6 + 3 theme rows in Theme Race) and "+ N more", phones 8 with your own row kept, so the TV's
    scoreboard no longer ran off screen and phones reach "Next round" without scrolling past 60 rows. (d) Picking the
    Double set in a big group fell over at round start (288 tiles can't deal 30 hands): it now uses the big-group
    sizing. (e) The TV header's join line truncates instead of pushing the buttons onto a second line.
    (f) **Follow-up** (user: cut it further if it doesn't hurt the experience): the TV group gets grid changes too
    (`TvGridPatched`; `TvGridThrottle` keeps a `SentGrid` per grid, reset by each snapshot, which every watcher gets
    together), and a big group's phones hear counts every 5 s while the TV hears them every 2 s (a second,
    counts-only `PlayerListSync` to the TV group). Measured with 30 bots moving every ~4 s: a phone ~0.4 MB an hour,
    the TV ~3.6, the room ~16 MB an hour (was ~30). Left alone: a compact wire format (MessagePack: every message
    changes shape) and rack diffs (~0.1 MB/h). At ~16 MB/h, Cloud Run's free hours (~50 a month) run out before the
    free 1 GiB of data does.
    (g) **Coming and going mid-round** no longer sends a full snapshot to every screen (~270 KB each time with 30
    players): whoever (re)joins gets one (`SnapshotFor`; if that's a watcher, the TV group's grids are brought up
    to date first so the shared baseline stays right), everyone else hears `PlayersChanged`. A VIP change or any
    lobby/results change still snapshots everyone. A big group's pool count from Co-op refills goes out at most
    once a second, except reaching or leaving 0 (`RoomSize.PoolUpdateDue`): ~0.6 → ~0.1 MB an hour per screen.
    (h) **Screens** (user spotted the code cut off in a TV screenshot): the TV header shortens only the join address
    (hidden below 1100 px), never the room code. Panel type was sized for 1920 only, so on a 1280-wide TV (many lay out
    at 1.5×) names shrank to "G.."; names, counts and VIP now scale with the screen (`clamp`) and a tight panel puts
    the count under the name. The phone lobby pins the VIP's GO! to the bottom while scrolling, and a big group's
    player list takes two columns (your own row spans both; others show VIP as its crown).

## Open questions (for the user)

- DESIGN.md §13 items (name, peeking, Party scoring tuning, hosting, sharing the engine with the client)
  are all still open except hosting (decision 57: Cloud Run). Peeking: still no (default).
