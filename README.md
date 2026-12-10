# Tile Party

A real-time word-tile race you play in the browser. Build a crossword from every tile in your rack before anyone else.

> "Tile Party" is a working title. See [DESIGN.md](DESIGN.md) for the full plan and [CLAUDE.md](CLAUDE.md) for decisions made along the way.

**Status:** Playable now: **Beat the clock** (Solo), **Race the CPU** (1–3 computer opponents, Easy / Medium / Hard), **Play with friends** online (2–8 players, each on their own device, CPUs optional), **Party mode** (a TV shows everyone's grid, phones are the racks, points across rounds), **Teams**, **Co-op**, **Theme Race** and **Solitaire** with a leaderboard. All seven milestones are built; what's left is real-device testing. To put it online for free, see [HOSTING.md](HOSTING.md).

The look and feel is specified in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md); preview its components at `/styleguide` while the server is running.

**Just want to play?** Sections 1–3 run it on your computer; section 4 adds phones on your Wi-Fi; section 9 puts it on the internet for anyone.

| Piece | Tech | Folder |
|---|---|---|
| Rules engine | C# class library, no I/O | `src/TileParty.Engine` |
| Game server | ASP.NET Core + SignalR (WebSockets), all state in memory | `src/TileParty.Server` |
| Web client | React + TypeScript + Vite + Tailwind | `client` |

---

## 1. Install the prerequisites

You need two things:

| Tool | Version | Check with | Get it |
|---|---|---|---|
| .NET SDK | 10.0 or newer | `dotnet --version` | https://dotnet.microsoft.com/download |
| Node.js | 22 or newer (includes npm) | `node --version` | https://nodejs.org |

On macOS with Homebrew:

```bash
brew install --cask dotnet-sdk
```

```bash
brew install node
```

On Windows with winget:

```bash
winget install Microsoft.DotNet.SDK.10
```

```bash
winget install OpenJS.NodeJS.LTS
```

On Linux, follow the .NET link above for your distro, or use Microsoft's install script:

```bash
curl -sSL https://dot.net/v1/dotnet-install.sh | bash -s -- --channel 10.0
```

(The script installs into `~/.dotnet`. Add that folder to your `PATH`.)

## 2. Get the code and install dependencies

`main` is the default branch and always holds the latest playable version. Work in progress lives on
`claude/*` branches and is merged into `main` when it's ready.

```bash
git clone https://github.com/tcarullo25/bananagrams-reimagined.git
```

```bash
cd bananagrams-reimagined
```

```bash
dotnet restore
```

```bash
npm --prefix client install
```

## 3. Run it

There are two ways. Use **development mode** while working on the code, and **single-server mode** to just play.

### Option A: development mode (hot reload)

Open two terminals in the repo folder.

Terminal 1, the game server on http://localhost:5080:

```bash
dotnet run --project src/TileParty.Server
```

Terminal 2, the client with hot reload on http://localhost:5173:

```bash
npm --prefix client run dev
```

Open **http://localhost:5173** and press **Play Solo**. The client dev server forwards game traffic (`/hub`) to the .NET server, so both must be running.

### Option B: single server (closest to production)

Build the client once. The build goes straight into the server's `wwwroot` folder:

```bash
npm --prefix client run build
```

Then run just the server:

```bash
dotnet run --project src/TileParty.Server
```

Open **http://localhost:5080**. Rebuild the client after any client change.

### Getting updates

```bash
git checkout main
```

```bash
git pull
```

```bash
npm --prefix client install
```

```bash
npm --prefix client run build
```

Then start the server again. Rebuild the client after every pull, or you'll be playing the previous build.

## 4. Play on your phones and TV

Your phones, TV and computer must be on the same Wi-Fi. One terminal is enough.

1. Build the client (once after each pull), as in Option B:

   ```bash
   npm --prefix client run build
   ```

2. Start the server so other devices can reach it. Plain `dotnet run` only answers your own computer
   (`localhost`); `--urls http://0.0.0.0:5080` opens it to your Wi-Fi:

   ```bash
   dotnet run --project src/TileParty.Server --urls http://0.0.0.0:5080
   ```

   If Windows asks about the firewall, click **Allow** (private networks).

3. Find your computer's address. On Windows run `ipconfig` and look for **IPv4 Address**; on macOS run
   `ipconfig getifaddr en0`. It looks like `192.168.1.23`.
4. On the phones (and the TV's browser), open `http://192.168.1.23:5080` with your number.
   For Party mode, open it on the TV first and pick **Play with friends → Host on a TV**; phones then join
   with the code or the QR code.

Use that `192.168…` address on the TV, not `localhost`: the QR code copies the TV's address.

**While changing code** you can use hot reload instead: run the server normally in one terminal and
`npm --prefix client run dev:lan` in a second; Vite prints a **Network** address (port 5173) to open on the
phone. If the phone can't connect, allow Node through the firewall.

## 5. Run the tests

Engine and server tests (xUnit):

```bash
dotnet test
```

Client unit tests (Vitest):

```bash
npm --prefix client test
```

End-to-end browser tests (Playwright) play real games against the real server on a phone-sized and a desktop-sized browser. The first time, download the browser:

```bash
npx --prefix client playwright install chromium
```

Then build the client and run the tests. They start their own server on port 5199.

```bash
npm --prefix client run build
```

```bash
npm --prefix client run e2e
```

## 6. How to play

On the home screen pick **Play solo** (Beat the clock, Race the CPU, Theme Race, Solitaire) or **Play with friends** (join or start a room, Host on a TV, Theme Race).

**Solitaire (with a leaderboard):** start with 21 tiles; empty your rack with a valid grid to **DRAW!** one more, until all 144 are down, then press **DONE!**. The rules are fixed (144 tiles, 3-letter minimum, no Assist) so every score compares. The server works out one number, and the leaderboard (home screen → **Leaderboard**, this week or all time) ranks by it:

```
score = speed × word multiplier − 100 × swaps − 50 × bad DONEs        (never below 0)
speed           = 3000 × 6 min ÷ (your time + 6 min)    3 min → 2000, 6 → 1500, 12 → 1000, 24 → 600
word multiplier = 1 + 0.25 × (average word length − 3)  avg 3 letters → ×1, 4 → ×1.25, 5 → ×1.5
```

The average counts every word on your finished grid, across and down. The results screen shows each part.

### Party mode and the TV

The TV is just a web page that shows every grid live; nobody plays on it. Everyone plays on their own phone.
The first phone to join is the **VIP** and runs the game (settings, GO!). Between rounds the TV shows the
results and the scoreboard (winner +3, anyone with 5 or fewer tiles left +1, first to 10 wins). Tap the
speaker icon on the TV for sound.

**Getting the game onto the TV.** Use whichever of these you have:

| Way | How | Notes |
|---|---|---|
| **Show on a TV** button | Create a room on your phone (or open **Host on a TV** on a laptop), then press **Show on a TV** in the lobby (on the host screen it's the cast icon, top right). Pick your TV from Chrome's list. | Chrome only, with a Chromecast or Google TV on the same Wi-Fi. Needs the game on https (hosted, see [HOSTING.md](HOSTING.md)), so it doesn't appear on a plain `http://192.168…` home-network address. Most likely Chrome on a computer; Chrome on Android may not offer it. |
| Laptop plugged into the TV (HDMI) | On the laptop open the game and pick **Play with friends → Host on a TV**. | The most reliable. The screen is kept awake during the game. |
| The TV's own browser | Open the game's address in the smart TV's (or game console's) browser and pick **Host on a TV**. | Older TV browsers can be slow with many players; try it once first. |
| Cast or mirror a laptop tab | Chrome's **Cast → Cast tab**, or AirPlay mirroring from a Mac, while showing **Host on a TV**. | A second of lag doesn't matter: the TV only displays. |

Then everyone joins on their phone with the 4-letter code or the QR code on the TV. Two things to get right:

- **The TV must reach the server**: the same Wi-Fi as the computer running it (section 4), or the hosted
  address.
- **Open the game on the TV by the address the phones will use.** The QR code and "go to…" line copy the
  TV's own address, so a TV that opened `localhost` would send phones to `localhost`.

Any room can have a TV, not only Party rooms: **Show on a TV** works from every lobby. Party rooms (made
with **Host on a TV**) add the points and the scoreboard. Friends who just want to watch can tick **Just
watch** when they join and see the TV view on their own phone.

**Co-op:** in the lobby the VIP switches **Game** to **Co-op** and picks Chill, Normal or Spicy. Everyone builds one grid together from a shared pool before the clock runs out; racks hold 7 and refill as you play, and SWAP trades 1 for 1. When the pool and every rack are empty, press DONE! together. Up to 3 stars: half the tiles used, everything placed in a valid grid, and a minute or more to spare.

**Teams:** in the lobby the VIP sets **Teams** to 2, 3 or 4. Each team builds one shared grid while everyone keeps their own rack; anyone can move any tile on the team's grid. DRAW! and DONE! need every rack on the team empty. Quick buttons ping your teammates (Vowel? / Consonant? / Stuck), and **Look here** then a tap on the grid points them at a spot.

**Playing with friends:** one person taps **Create a room** and gets a 4-letter code and an invite link. Everyone else opens the link, or taps **Play with friends** and types the code. The first person in is the **VIP**: they pick the settings (CPU players, starting tiles, pool, shortest word, what an invalid DONE costs), can remove players, and press **GO!**. Anyone who joins mid-round is dealt in next round. To play with people in the same house, everyone opens the address from section 4 on their phone.

- Press **GO!** to get your tiles (21 by default; in Solo pick 11–30 on the start screen).
- **Tap** a rack tile, then **tap** a spot on the grid to place it. Or **drag** it there.
- **Tap-to-type (phones):** after you place a tile (tap it, then a spot), a yellow cursor waits on the next spot, so just keep tapping rack tiles to spell the word. It follows the word the tile joined (across by default); tap the yellow spot to go down instead. Tapping an empty spot first starts it too. Rather place each tile yourself? Tap a tile, then the spot you want: it goes there. Dragging a tile or tapping the rack's empty space stops it. On a computer, clicking a tile into place moves the keyboard cursor after it, so you can type the rest.
- Tap or drag a placed tile to move it. Tap a placed tile, then tap the rack, to take it back. Drag it onto the rack works too.
- **Undo** (the curved-arrow button on the rack) takes back the last tile you placed.
- **Pan** by dragging empty space. **Zoom** with a pinch, the mouse wheel or the **+ / − buttons** in the grid's corner; the **fit** button (or a double-tap on empty space) brings the whole grid back into view.
- Stuck with a Q? Drag it onto **SWAP** to trade it for 3 random tiles.
- **Starting tiles and pool** (start screen): how many tiles everyone starts with (7–30), and in CPU races how many sit in the shared pool you DRAW from. Games use the standard 144-tile mix (A×13, E×18, two each of J, K, Q, X, Z…) and never more than those 144 tiles; smaller games scale every letter down.
- **Shortest word** (start screen): 3 letters by default, or 2. It applies to every word on the grid, crossings included, and to the CPUs.
- When your rack is empty and every row and column reads as a word, all connected, press **DONE!**

**Racing the CPU** uses the full rules:

- Empty your rack with a valid grid and press **DRAW!**: *everyone* (you and every CPU) takes one tile from the pool. The CPUs do the same to you.
- The bar under the timer shows each CPU's tiles left on its rack and tiles placed. You never see its letters, and it never sees yours.
- Once the pool has fewer tiles than players, the button becomes **DONE!**. First valid DONE wins.
- An invalid DONE freezes you for 15 seconds, and you must change your grid before trying again.
- Difficulty: **Easy** sticks to short words and takes about 3½ minutes for its first 21 tiles; **Medium** about 2 minutes; **Hard** about 1 minute, with long words.

**On a PC you can play with just the keyboard.** A marigold (yellow) cursor sits on the grid:

| Key | Does |
|---|---|
| A–Z | Place that letter at the cursor and move on (typing over a letter already there steps through it) |
| Backspace | Delete: takes back the tile under the cursor, or the one before it |
| Arrows | Move the cursor. An arrow across your current direction turns the cursor that way first |
| Space | Switch between across and down |
| Click a cell | Move the cursor there, pointing the way the tiles around it suggest (click again to flip) |
| Enter | DRAW! / DONE! (also GO! and Play again) |
| Shift + letter | Swap that letter for 3 new tiles (Enter confirms, Esc cancels) |
| ? | Show the list of keys |

**Handy extras:**

- **Long-press** a tile on your grid to pick up its whole word, then tap a spot to move it or tap your rack to take it back.
- **Assist** (start screen or lobby) underlines words that aren't in the dictionary as you build.
- **House words** (online lobby): the VIP can allow up to 50 extra words, like names or in-jokes.
- **Settings** (home screen): sound, vibration and your name, for this device.
- **Screen stays on** during a round (and on the TV), so a phone doesn't lock while you think. Supported in Chrome and in Safari on iOS 16.4 or later.
- **How to play** (home screen): a seven-step walk-through of the rules and controls.
- **Install it:** on a phone, use the browser's *Add to Home Screen* (iPhone: Share → Add to Home Screen) to get a full-screen app icon.

Words come from the public-domain ENABLE word list (`data/enable1.txt`). It reads left-to-right and top-to-bottom only.

## 7. Project layout

```
src/TileParty.Engine/        Pure rules: tiles, pool, grid, validator, game modes
  Bots/                      CPU player brain (BotBrain) and difficulty profiles
src/TileParty.Server/        ASP.NET Core host, SignalR hub (/hub), rooms
  Contracts/                 Messages exchanged with the client (mirrored in client/src/lib/contracts.ts)
  Rooms/                     Room (single command queue per game), RoomManager, room codes
tests/TileParty.Engine.Tests/
tests/TileParty.Server.Tests/
client/                      React app
  src/lib/                   Contracts, board state, SignalR wrapper (unit tested)
  src/components/            Grid surface, rack, action bar, results
  src/pages/                 Landing and Solo screens
  e2e/                       Playwright tests
data/                        Word list and family-filter blocklist
```

## 8. Configuration

Server settings live in `src/TileParty.Server/appsettings.json` under `TileParty`, or come from environment variables with a double underscore, for example `TileParty__ReconnectGrace=00:01:30`.

| Setting | Default | What it does |
|---|---|---|
| `TileParty:ReconnectGrace` | `00:01:00` | How long a dropped player keeps their seat |
| `TileParty:EmptyRoomLifetime` | `00:30:00` | Rooms are removed this long after everyone leaves |
| `TileParty:MaxRoomLifetime` | `04:00:00` | Rooms are removed this long after creation regardless |
| `TileParty:DataDirectory` | `data` next to the server binary | Where `enable1.txt` and `blocklist.txt` are read from |
| `TileParty:BotSpeedMultiplier` | `1` | Scales CPU pauses. `0.5` = twice as fast, `0` = instant (tests) |
| `TileParty:AllowTestTiles` | `false` | Lets clients choose exact tiles (and a fixed deal). **Tests only, never in production.** |
| `TileParty:LeaderboardPath` | empty (memory only); `leaderboard.json` in development; `/data/leaderboard.json` in the Docker image | Where Solitaire scores are saved |

To change the server port, set `ASPNETCORE_URLS`, for example `ASPNETCORE_URLS=http://localhost:6000`. If you do that in development mode, also update the proxy target in `client/vite.config.ts`.

## 9. Deploy it (play with anyone, anywhere)

Running it on your own computer only works for people on your Wi-Fi. To put it online for free, follow
**`HOSTING.md`** (Google Cloud Run, about 15 minutes once).

The whole game is one container (`Dockerfile`: the React client built into the .NET server, port 8080),
so any host that runs a container with WebSockets works. Run exactly **one** copy: rooms live in memory.
To try the image locally (needs Docker): `docker build -t tile-party .` then
`docker run -p 8080:8080 tile-party` and open http://localhost:8080.

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `Can't reach the game server` in the browser | The .NET server isn't running, or isn't on port 5080. Start it (step 3). |
| `Address already in use` | Something else is on port 5080 or 5173. Stop it, or change the port (section 8). |
| Blank page at http://localhost:5080 | You haven't built the client yet: `npm --prefix client run build`. Or use development mode. |
| Phone or TV can't open `http://192.168…:5080` | Same Wi-Fi? Started the server with `--urls http://0.0.0.0:5080`? Allowed it through the firewall? (section 4) |
| `dotnet: command not found` | Install the .NET 10 SDK, then open a new terminal so `PATH` updates. |
| Playwright says the browser is missing | Run `npx --prefix client playwright install chromium`. |
| No **Show on a TV** button | It needs Chrome, a Chromecast or Google TV on the same Wi-Fi, and the game on https (hosted). Otherwise use a laptop on HDMI, the TV's browser, or Chrome's own Cast menu (section 6). |
| The TV tells phones to go to `localhost` | The TV opened the game as `localhost`. Open it by the address the phones use (the `192.168…` address from section 4, or the hosted link). |
