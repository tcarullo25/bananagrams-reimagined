# CLAUDE.md

Working notes for Claude Code. `DESIGN.md` is the spec; this file summarizes it and records decisions.

## Project in one paragraph

"Tile Party" (working title, avoid "banana"/"-grams") is a browser-based, real-time word-tile race.
Players build crossword-style grids from letter tiles. Modes: Solo, Classic Online, Party (TV, flagship),
Teams (shared grid per team), Co-op. Stack: .NET 10 engine + ASP.NET Core/SignalR server (authoritative,
in-memory), React + TypeScript + Vite client. Our terms: **Go, Draw, Swap, Done, Pool, Rack, Grid**:
never "Split / Peel / Dump / Bananas".

## Ground rules (from DESIGN.md)

- One milestone at a time (DESIGN.md §12). Don't start the next until acceptance criteria pass.
- `TileParty.Engine` is pure: no I/O, no networking, no `DateTime.Now` (time is passed in), seeded RNG.
- Engine methods return result objects and never throw for invalid moves.
- Server is authoritative; clients send intents.
- When the spec is ambiguous, pick the simpler option and record it below.

## Commands

```bash
dotnet build
dotnet test
```

Requires the .NET 10 SDK.

## Layout

```
src/TileParty.Engine/        pure rules library
tests/TileParty.Engine.Tests/ xUnit tests (TestKit.cs has rigging helpers)
data/enable1.txt             word list (public domain ENABLE)
data/blocklist.txt           family-filter blocklist (placeholder, empty)
```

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
| `IGameMode.cs`, `ClassicMode.cs` | mode rules: owners, participants, Draw / Swap / Done / Tick |
| `Game.cs` | façade: `Start`, place/move/return/`MoveTiles`, Draw, Swap, Done, `RemovePlayer`, `Tick`, `DrainEvents` |
| `GameEvents.cs`, `RoundResults.cs` | domain events and end-of-round results |

## Milestone status

- **M0 Engine: done.** 90 tests pass. Section 10 edge cases covered at engine level: 1–8, 14, 15,
  plus 9 and 10 using a test-only shared-grid mode (`SharedGridMode` in `TestKit.cs`) until real Teams
  mode lands in M4. Deferred: 11 (Co-op, M5), 12 and 13 (reconnect / TV rejoin, server-level, M2/M3).
- Next: **M1** server skeleton + Solo.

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

## Open questions (for the user)

- **A. Two-letter words missing from ENABLE** (QI, ZA, and similar). Options: ship a small public-domain
  supplement list, or accept ENABLE as-is. The design's toast example ("QI is valid!") assumes QI works.
- DESIGN.md §13 items (name, peeking, Party scoring tuning, hosting, sharing the engine with the client)
  are all still open.
