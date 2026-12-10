# Tile Party — Design Plan

> **Working title.** "Tile Party" is a placeholder. Before launch, pick a name that avoids "banana" and "-grams" (Bananagrams is a trademark), and check the App Store and USPTO for conflicts.

## How to use this document (for Claude Code)

- Build **one milestone at a time** (section 12). Do not start a milestone until the previous one's acceptance criteria pass.
- The **rules engine is a pure C# library with no networking**. Write its unit tests first and keep it deterministic (a seeded random number generator).
- The **server is authoritative**. Clients send *intents*; the server decides what happened.
- Keep a `CLAUDE.md` at the repo root that summarizes this file, plus any decisions made along the way.
- When this doc is ambiguous, choose the simpler option and write the decision down in `CLAUDE.md`.

---

## 1. Product summary

A real-time word-tile race game, playable in any browser with no app install. Each player builds their own crossword-style grid from letter tiles, racing to use every tile.

Modes:

| Mode | Who | Screens | Summary |
|---|---|---|---|
| **Solo** | 1 player | Phone or desktop | Race the clock with a fixed starting hand. |
| **Classic Online** | 2–8 players | Each on their own device | Private room by link or code; everyone races their own grid. |
| **Party (TV)** | 2–8 players in one room | One shared screen + phones | Jackbox-style: phones are tile racks, the TV shows every grid live. |
| **Teams** | 2–4 teams of 2–4 | Phones (+ optional TV) | Each team builds **one shared grid**, each teammate has their own rack. |
| **Co-op** | 2–6 players | Phones (+ optional TV) | Everyone builds **one grid together** against the clock. |

**Differentiators:** Party (TV) mode and Teams/Co-op. Classic and Solo are table stakes.

**Non-goals for v1:** accounts and login, ranked matchmaking with strangers, AI bots, native apps, monetization.

---

## 2. Terminology (use our own words)

Do not use Bananagrams' calls ("Split", "Peel", "Dump", "Bananas"). Use these instead:

| Concept | Our term | UI label |
|---|---|---|
| Start of a round, everyone flips tiles | **Go** | "GO!" |
| My rack is empty and my grid is valid, so everyone takes one tile | **Draw** | "DRAW!" |
| Trade 1 tile back for 3 new ones | **Swap** | "SWAP" |
| Claim the win at the end | **Done** | "DONE!" |
| Shared pile of face-down tiles | **Pool** | "Pool: 37" |
| Tiles in a player's hand, not yet placed | **Rack** | |
| A player's (or team's) placed tiles | **Grid** | |

---

## 3. Core rules (shared by all modes)

### 3.1 Tile set

The default is 144 tiles with this distribution. Make it configurable in `TileSetDefinition` so we can tune it.

```
A13 B3 C3 D6 E18 F3 G4 H3 I12 J2 K2 L5 M3
N8 O11 P3 Q2 R9 S6 T9 U6 V3 W3 X2 Y3 Z2      (total 144)
```

A "Double" setting (288 tiles) is used for 7–8 players and for large Teams games.

### 3.2 Starting hand

| Players (or participants) | Tiles each |
|---|---|
| 1–4 | 21 |
| 5–6 | 15 |
| 7–8 | 11 |

Hand size is configurable per room.

### 3.3 Grid validity

A grid is **valid** when all of these are true:

1. It has at least one tile.
2. All placed tiles form a **single connected component** (4-directional adjacency).
3. Every maximal horizontal run of 2 or more letters is a dictionary word, read left to right.
4. Every maximal vertical run of 2 or more letters is a dictionary word, read top to bottom.
5. Single isolated letters are not allowed (this follows from rule 2 whenever there are 2 or more tiles). A grid of exactly 1 tile is invalid.

### 3.4 Actions

- **Place, move or return tile:** free and unlimited. Tiles can move between rack and grid, or within the grid.
- **Swap:** return one rack or grid tile to the pool and receive 3 random tiles.
  - Allowed only if the pool has 3 or more tiles.
  - The returned tile is shuffled back into the pool.
- **Draw:** allowed only when the player's rack is empty **and** their grid is valid (checked by the server).
  - Every participant in the game receives 1 tile from the pool.
  - Allowed only if the pool holds at least as many tiles as there are participants. Otherwise the button becomes **Done**.
  - If the grid is invalid, the server rejects the Draw with the list of bad words. There is no penalty.
- **Done:** allowed only when the rack is empty and the pool holds fewer tiles than there are participants.
  - The server validates the grid.
  - Valid: the player (or team) wins the round.
  - Invalid: a penalty applies (section 3.5).

### 3.5 Invalid "Done" penalty (room setting)

- **Party (default):** the player is frozen for 15 seconds and can't press Done again until the grid changes.
- **Strict (classic rule):** the player is out of the round. Their tiles return to the pool and play continues.

### 3.6 Round end

- The round ends at the first valid Done, or when a mode-specific condition is met (the timer runs out in Solo and Co-op).
- **Results screen:** winner, the winner's grid with words highlighted, everyone's tiles remaining, longest word, and the fastest Draw.
- **Party scoring across rounds (optional):** winner +3, then +1 for each other player who has 5 or fewer tiles left on their rack. First to N points wins (default 10).

---

## 4. Mode specifications

### 4.1 Solo

- The player gets 21 tiles (configurable 11–30). There's no pool interaction except **Swap** (pool = remaining tiles).
- **Goal:** a valid grid using all tiles. The timer counts **up**, and the result is the time taken.
- **Daily Solo (stretch):** the same seed for everyone each day (seed = `yyyyMMdd`) and a shareable emoji result. Daily puzzles exist elsewhere, so this is low priority.
- Solo still runs through the server (a room of 1) so there's one engine and one code path.

### 4.2 Classic Online

- The host creates a room and gets a 4-letter code and link. Others join from the link, no account needed.
- 2–8 players race their own grids using the full rules in section 3.
- Players see opponents only as compact cards showing name, tiles on rack and grid size. Opponents' grids appear on the results screen.

### 4.3 Party (TV) mode — flagship

**Setup flow**

1. On a laptop, smart TV browser or a cast tab, someone opens `/host` and gets a big screen showing the room code, a QR code and the join URL. Or, in Chrome with a Chromecast nearby, anyone presses **Show on a TV** in a lobby: it casts `/host?room=CODE` (that room's TV screen) with the Presentation API (CLAUDE.md decision 58).
2. Players open the URL on their phones and enter the code and a name. They appear on the TV with a join animation.
3. The first player to join is the **VIP**: they start the game and change settings from their phone. The TV has no controls.

**TV screen during a round**

- An auto-layout grid of panels, one per player (up to 8). Each panel shows the player's name, color, tile count on their rack and **their grid rendered live**, auto-zoomed to fit.
- A top bar shows the pool count, elapsed time and round number.
- An event ticker and celebratory moments: "Maya DRAW! Everyone +1" with a sound and flash, "Leo SWAP," "Sam froze, invalid DONE".
- A spotlight now and then: briefly enlarge the panel of whoever just drew, or whoever has the fewest tiles.
- Panels are read-only and never show anyone's rack letters.

**Phone screen**

- The same player UI as Classic (section 7.2), plus a big "Look at the TV!" cue on events.

**Between rounds**

- The TV shows results with the winning grid and its words animating in, a scoreboard and awards ("Longest word: QUIZZED").
- The VIP's phone shows "Next round" and settings.

**Audience and spectators**

- Spectators who join beyond 8 players, or who choose "watch," see the TV view on their own phone.
- v1 has no voting. Audience voting is a stretch goal.

### 4.4 Teams

- 2–4 teams of 2–4 players. The lobby offers auto-balance or a manual team pick.
- **Each team shares ONE grid.** Each player has their **own rack**.
  - Any teammate can place, move or return any tile on the team grid.
  - A tile on the team grid returned by a teammate goes to **that teammate's rack**.
- **Draw:** allowed when **every rack on the team** is empty and the team grid is valid. Every *player* in the game gets 1 tile, and the participant count = number of players.
- **Swap:** any player can swap a tile from their own rack.
- **Done:** a team can press it when all of the team's racks are empty and the pool holds fewer tiles than there are players.
- **Team communication:** quick pings like "Need a vowel" or "I'm stuck on Q," plus the ability to highlight a grid cell for teammates. No free-text chat in v1.
- **Conflict handling:** all team grid edits go through the room's single command queue (section 8.3). If two teammates target the same empty cell, the first command wins and the second gets `ActionRejected(CellOccupied)`. That client rolls back its optimistic move.

### 4.5 Co-op

v1 ships one variant. Variant B is a stretch goal.

**Variant A, "Build Together" (v1):**

- All players share one grid and a **shared pool of N tiles**. The default N is 40 + 10 × players, configurable.
- Each player holds a rack of 7, refilled from the shared pool after any placement until the pool is empty.
- **Goal:** place every tile in a valid grid before the timer ends (default 5:00).
- **Score:** stars for tiles used, a valid final grid and time remaining.
- **Swap:** any player can swap. The pool shuffles.
- Difficulty presets (Chill, Normal, Spicy) change N, the timer and whether the dictionary is family-filtered.

**Variant B, "Relay" (stretch):** each player builds their own grid, but the team wins only when everyone finishes. A player can "pass" one rack tile to a teammate (cooldown 20 seconds).

---

## 5. Dictionary

- **Licensing:** do **not** use NWL/TWL (NASPA) or Collins Scrabble Words. They are licensed and not free for commercial use. Use **ENABLE2K** (public domain, ~173k words) as the base.
- **Family filter (on by default in Party):** a blocklist file removes offensive words.
- **House rules:** the room host can add up to 50 extra allowed words for that room, such as names or slang.
- **Server side:** load once at startup into a `FrozenSet<string>` (uppercase A–Z only). Validation is O(1) per word.
- **Client side (optional "Assist" setting, off by default):** the client downloads a gzipped word list (~500 KB) once and caches it, so it can underline invalid words live. The server remains the source of truth.
- Words must be 2 or more letters. Store everything uppercase.

---

## 6. Architecture

```
[Phone / Desktop browser]  --SignalR (WebSocket)-->  [ASP.NET Core server]
[TV / Host browser]        --SignalR (WebSocket)-->        |
                                                    RoomManager
                                                      └─ Room (one per game)
                                                           ├─ Command Channel (single consumer)
                                                           └─ GameEngine (pure library)
```

### 6.1 Stack

- **Server:** .NET 10, ASP.NET Core, SignalR. No database in v1; all room state is in memory.
- **Engine:** a separate class library, `TileParty.Engine`, with no ASP.NET dependency.
- **Client:** React + TypeScript + Vite, Tailwind CSS, `@microsoft/signalr`. Ship as a PWA so it can be added to the home screen.
- **Rendering:** player grids use DOM elements on a pannable and zoomable surface. TV panels use a `<canvas>` per panel for performance with 8 grids.
- **Tests:** xUnit for the engine and room logic, Vitest for client logic, Playwright for end-to-end (multiple browser contexts simulating players plus the TV).
- **Deploy:** a single container on Fly.io or Azure App Service with WebSockets enabled. One instance in v1.

### 6.2 Repository layout

```
/src
  /TileParty.Engine         # pure rules: tiles, bag, grid, validator, modes
  /TileParty.Server         # ASP.NET Core host, SignalR hub, rooms
/tests
  /TileParty.Engine.Tests
  /TileParty.Server.Tests
/client                     # React app: routes /, /join, /play, /host, /solo
/data
  enable2k.txt
  blocklist.txt
CLAUDE.md
DESIGN.md
```

---

## 7. Client UX

### 7.1 Routes

| Route | Purpose |
|---|---|
| `/` | Landing page: Play Solo, Create Room, Join, Use this screen as the TV |
| `/join/:code?` | Name entry plus code (prefilled from the link or QR code) |
| `/play/:code` | Player game screen (all multiplayer modes) |
| `/host` → `/host/:code` | TV screen |
| `/solo` | Solo mode |

### 7.2 Player screen (phone-first, portrait)

- **Top bar:** pool count, timer, my rack count, a mini opponent strip (or teammates in Teams).
- **Center:** the grid canvas.
  - One-finger pan on empty space, pinch to zoom, double-tap to recenter.
  - A light dot pattern marks grid cells.
- **Bottom:** the rack. Tiles scroll horizontally, with a shuffle button and an alphabetize button.
- **Placing tiles**, with two methods that both work:
  1. **Tap to place:** tap a rack tile to select it, then tap a cell. The most reliable on phones; the default.
  2. **Drag:** drag a tile from rack to cell, cell to cell, or cell to rack.
- **Word-level actions:**
  - Long-press a placed tile to select its whole word, then drag the word, or tap the rack to return all its tiles.
  - "Return all" button with a confirmation.
- **Action buttons**, which change by state:
  - **DRAW!** glows when the rack is empty.
  - **DONE!** glows when the pool is low.
  - **SWAP** is a drop zone: drag a tile onto it, then confirm.
- **Feedback:** haptics on place, draw and error.
  - Rejected actions show a short toast with the reason, such as "QI isn't… wait, QI is valid! / ZOOT isn't a word."
  - With Assist on, invalid words get a dashed underline plus an icon, never color alone.
- Optimistic updates: tiles move instantly and roll back on `ActionRejected`.

### 7.3 TV screen (landscape, 16:9)

- Large type readable from 3 meters, high contrast and a dark theme.
- **Lobby:** the code in huge letters, the QR code, player avatars and colors, and a "VIP starts the game" hint.
- **In game:** section 4.3. Panels auto-arrange for 2–8 players. Each grid canvas auto-fits its bounding box with padding.
- Sound effects (mutable) for joins, Go, Draw, Swap, a freeze and the win.

### 7.4 Room codes

4 characters from consonants only (`BCDFGHJKLMNPQRSTVWXZ`), so codes never spell words, including offensive ones. Codes are case-insensitive.

---

## 8. Server design

### 8.1 Core types (C#, in Engine)

```csharp
public readonly record struct TileId(int Value);
public readonly record struct Tile(TileId Id, char Letter);
public readonly record struct Cell(int X, int Y);

public sealed class TileBag     // seeded RNG; Draw(n), Return(tile), Count
public sealed class Grid        // Dictionary<Cell, Tile>; Place/Move/Remove; Bounds; Version
public sealed class Rack        // List<Tile>
public static class GridValidator
{
    // returns IsValid + list of invalid words (with cells) + IsConnected
    public static ValidationResult Validate(Grid grid, IWordList words);
}

public interface IGameMode      // Classic, Teams, CoopBuild, Solo
{
    Participants;               // players or teams
    CanDraw / ApplyDraw / CanSwap / ApplySwap / CanDone / ApplyDone / Tick(time)
}

public sealed class GameState   // mode, bag, racks by player, grids by owner (player or team), phase, clock
```

**Rules:**

- The engine has no `DateTime.Now`; time is passed in.
- The engine has no I/O.
- Every public method returns a result object. Never throw for invalid moves.

### 8.2 Grid limits

- Coordinates are ints, centered at (0, 0).
- Reject placements that would make the bounding box larger than 40 × 40, to prevent abuse and keep rendering sane.

### 8.3 Room concurrency

- Each `Room` owns a `Channel<RoomCommand>` with **one consumer task**. Every hub call becomes a command, so there are no locks on game state.
- The consumer applies the command to the engine, then publishes events to SignalR groups:
  - `room:{code}` for everyone.
  - `room:{code}:tv` for host screens.
  - Per-connection messages for private rack data.
- A ticker command every 250 ms handles timers, freeze expiry and Co-op countdowns.
- `RoomManager` is a singleton `ConcurrentDictionary<string, Room>`.
- Rooms are removed 30 minutes after the last connection leaves, or 4 hours after creation, whichever comes first.

### 8.4 Identity and reconnection

- On join, the server issues a `playerToken` (GUID). The client stores it in `localStorage` per room code.
- On reconnect, the client calls `JoinRoom(code, name, role, playerToken)`, and the server rebinds the connection and sends a full snapshot.
- **Disconnected players:**
  - Shown as "reconnecting…" for 60 seconds.
  - After that they are removed from the round, their rack and grid tiles return to the pool, and participant counts update.
  - Late joiners spectate until the next round.

### 8.5 SignalR contract

Client → server (hub methods). Every action carries a `clientActionId` for acks and rollback.

```
CreateRoom(mode, settings)                      -> { code, playerToken }
JoinRoom(code, name, role, playerToken?)        // role: Player | Host | Spectator
UpdateSettings(settings)                        // VIP only, lobby only
SetTeam(playerId, teamId)                       // VIP only, Teams lobby
StartRound()                                    // VIP only
PlaceTile(clientActionId, tileId, x, y)
MoveTile(clientActionId, tileId, x, y)
ReturnTile(clientActionId, tileId)
MoveTiles(clientActionId, [{tileId, x, y}])     // word drag, atomic
Draw(clientActionId)
Swap(clientActionId, tileId)
Done(clientActionId)
Ping(kind, cell?)                               // Teams quick pings
Kick(playerId)                                  // VIP only
LeaveRoom()
```

Server → client (events):

```
RoomSnapshot(lobby | game state visible to this connection)
PlayerJoined / PlayerLeft / PlayerReconnecting
RoundStarting(countdownSeconds)
RoundStarted(yourRack, publicState)
RackChanged(yourRack)                           // private
GridPatched(ownerId, version, changes[])        // throttled to <=10/s per owner for TV
ActionAck(clientActionId)
ActionRejected(clientActionId, reasonCode, details)  // e.g. InvalidWords["ZOOT"], PoolTooSmall, CellOccupied, Frozen
DrawHappened(byOwnerId, poolCount)              // everyone's new tile arrives via RackChanged
SwapHappened(byPlayerId, poolCount)
PlayerFrozen(playerId, untilUtc)
RoundEnded(results)
Scoreboard(scores)
TeamPing(fromPlayerId, kind, cell?)
```

Put all event and DTO definitions in `TileParty.Server/Contracts`, and mirror them by hand in `client/src/contracts.ts`. Auto-generating the TypeScript types is a later nice-to-have.

### 8.6 Hidden information

- A rack's letters are sent only to its owner. Others see only rack counts.
- Grids are public to the TV, and to everyone at round end.
- During Classic, opponents see grid *sizes*, not contents.
- Team grids are visible to teammates. In Teams, the TV shows all team grids.

---

## 9. Settings (per room)

| Setting | Default | Range |
|---|---|---|
| Starting hand | by player count | 7–30 |
| Tile set | Standard 144 | Standard, Double 288 |
| Invalid Done penalty | Party freeze 15 s | Party freeze 5–30 s, Strict |
| Family filter | On (Party), Off (others) | On/Off |
| Assist (live invalid-word underline) | Off | On/Off |
| House words | none | up to 50 |
| Party points to win | 10 | 5–30 |
| Co-op timer | 5:00 | 2:00–10:00 |
| Co-op difficulty | Normal | Chill / Normal / Spicy |

---

## 10. Edge cases (must have tests)

1. Two players press Draw at the same moment: the first command processed wins, and the second is re-evaluated against the new state.
2. A Draw that would leave the pool short (pool < participants): reject with `PoolTooSmall`, and the UI switches to Done.
3. A Swap when the pool has fewer than 3 tiles: reject.
4. A Done with a disconnected grid: invalid, with the penalty applied.
5. A grid containing only one 2-letter word: valid if the word is in the dictionary.
6. Words that read correctly only in reverse: invalid (left to right and top to bottom only).
7. Q without U, such as QI or QAT: valid if in the dictionary.
8. A player leaves mid-round: tiles return to the pool, and the participant count changes for the next Draw check.
9. In Teams, two teammates target the same cell: the second gets `CellOccupied`.
10. In Teams, one teammate returns a tile that another teammate placed: it goes to the returner's rack.
11. In Co-op, the timer expires with tiles on racks: the round ends and the score counts only tiles in a valid grid.
12. Reconnecting mid-round restores the exact rack and grid.
13. The host (TV) disconnects: the game continues on phones, and the TV can rejoin by code.
14. Bounding-box overflow: the placement is rejected.
15. A seeded game replays identically: the same seed and command sequence produce the same final state (a determinism test).

---

## 11. Non-functional requirements

- **Latency:** an action ack within 150 ms on a normal connection.
- **TV update:** grid changes visible on the TV within 300 ms.
- **Scale (v1):** one instance handles 200 concurrent rooms of 8.
  - Later, add a Redis backplane and route each room to a fixed server instance.
- **Mobile:** runs smoothly on a 4-year-old phone. Avoid re-rendering the whole grid on each tile move.
- **Accessibility:** never use color alone. Tile letters are at least 20 px on phones, and TV text is at least 32 px. Respect `prefers-reduced-motion`.
- **Privacy:** no accounts, only names, and no analytics beyond anonymous counts in v1.
- **Abuse:** a profanity filter on display names (the same blocklist), and rate-limit hub calls (20 actions/second per connection).

---

## 12. Milestones and acceptance criteria

### M0: Engine (no UI, no network)

- `TileBag`, `Grid`, `Rack` and `GridValidator`, with all core rules from section 3 implemented in `ClassicMode`.
- **Done when:** 50 or more unit tests pass, including every engine-level edge case in section 10, and a seeded determinism test exists.

### M1: Server skeleton plus Solo

- ASP.NET Core host, `GameHub`, `RoomManager`, the command channel, and the dictionary loader.
- React app with the `/solo` route: rack, grid canvas, tap-to-place and drag, Swap, timer, win screen.
- **Done when:** a full Solo game is playable on an iPhone and an Android phone, and the results screen shows time and words.

### M2: Classic Online

- Create and join by code or link, a lobby, the VIP role, Draw, Done, the invalid Done penalty, the results screen, and reconnection.
- **Done when:** a Playwright test runs 4 simulated players through a full round to a winner, and a mid-round reconnect test passes.

### M3: Party (TV) mode

- `/host` screen: lobby with QR code, live panels for up to 8 players, event ticker, sounds, results, scoreboard across rounds.
- **Done when:** a real party test with 4+ phones and a TV gives smooth updates, and the scoreboard carries across 3 rounds.

### M4: Teams

- Shared team grids, per-player racks, team Draw and Done rules, quick pings, and team panels on the TV.
- **Done when:** a 2v2 Playwright test plays to a winner, and the conflict tests from section 10 (#9, #10) pass.

### M5: Co-op ("Build Together")

- A shared grid, a shared pool, racks of 7 that refill, timer, star scoring, difficulty presets.
- **Done when:** 3 players can finish a Chill game, and the timeout scoring test passes.

### M6: Polish

- PWA install, haptics, the Assist setting, house words, a settings screen, landing page copy, an "How to play" animation, and error and empty states.

### Stretch (post-v1)

- Daily Solo with share results.
- Co-op Relay.
- Audience voting in Party.
- Simple bots for Solo and Classic.
- Accounts and stats (EF Core plus Postgres).
- A one-time "Party Pack" unlock for monetization.

---

## 13. Open decisions (record answers in CLAUDE.md)

1. Final name and visual identity (tile style, colors).
2. Whether Classic opponents can peek at each other's grids mid-round (the default is no).
3. Whether the Party scoring formula needs tuning after playtests.
4. Hosting provider (Fly.io vs Azure App Service).
5. Whether to share engine logic with the client later (for example via Blazor or a WASM build), so Solo and Assist work fully offline.
