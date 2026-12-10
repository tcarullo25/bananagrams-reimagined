# Tile Party

A real-time word-tile race you play in the browser. Build a crossword from every tile in your rack before anyone else.

> "Tile Party" is a working title. See [DESIGN.md](DESIGN.md) for the full plan and [CLAUDE.md](CLAUDE.md) for decisions made along the way.

**Status:** Playable now: **Beat the clock** (Solo), **Race the CPU** (1–3 computer opponents, Easy / Medium / Hard), **Play with friends** online (2–8 players, each on their own device, CPUs optional), **Party mode** (a TV shows everyone's grid, phones are the racks, points across rounds), **Teams** and **Co-op**. All seven milestones are built; what's left is real-device testing and hosting it somewhere.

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

## 4. Play on your phone

Your phone and computer must be on the same Wi-Fi.

1. Start the server (Terminal 1 above).
2. Start the client so it listens on your network, not just your computer:

   ```bash
   npm --prefix client run dev:lan
   ```

3. Vite prints a **Network** address such as `http://192.168.1.23:5173`. Open that on your phone.

If the phone can't connect, your computer's firewall is probably blocking port 5173. Allow Node through the firewall, or on macOS allow incoming connections for `node` when prompted.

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

Pick **Play Solo** (beat the clock), **Race the CPU**, **Solitaire**, or **Play with friends** on the home screen.

**Solitaire (with a leaderboard):** start with 21 tiles; empty your rack with a valid grid to **DRAW!** one more, until all 144 are down, then press **DONE!**. The rules are fixed (144 tiles, 3-letter minimum, no Assist) so every score compares. The server works out one number, and the leaderboard (home screen → **Leaderboard**, this week or all time) ranks by it:

```
score = speed × word multiplier − 100 × swaps − 50 × bad DONEs        (never below 0)
speed           = 3000 × 6 min ÷ (your time + 6 min)    3 min → 2000, 6 → 1500, 12 → 1000, 24 → 600
word multiplier = 1 + 0.25 × (average word length − 3)  avg 3 letters → ×1, 4 → ×1.25, 5 → ×1.5
```

The average counts every word on your finished grid, across and down. The results screen shows each part.

**Party mode (TV):** on a laptop plugged into the TV (or a smart-TV browser), open the game and pick **Host on a TV**. The TV shows a room code and a QR code; everyone joins on their phone. The first phone in is the VIP and runs the game; the TV just shows everyone's grid live, who drew, who's frozen, and the scoreboard (winner +3, anyone with 5 or fewer tiles left +1, first to 10 wins). Tap the speaker icon on the TV for sound. Phones must reach the server over your network (section 4).

**Co-op:** in the lobby the VIP switches **Game** to **Co-op** and picks Chill, Normal or Spicy. Everyone builds one grid together from a shared pool before the clock runs out; racks hold 7 and refill as you play, and SWAP trades 1 for 1. When the pool and every rack are empty, press DONE! together. Up to 3 stars: half the tiles used, everything placed in a valid grid, and a minute or more to spare.

**Teams:** in the lobby the VIP sets **Teams** to 2, 3 or 4. Each team builds one shared grid while everyone keeps their own rack; anyone can move any tile on the team's grid. DRAW! and DONE! need every rack on the team empty. Quick buttons ping your teammates (Vowel? / Consonant? / Stuck), and **Look here** then a tap on the grid points them at a spot.

**Playing with friends:** one person taps **Create a room** and gets a 4-letter code and an invite link. Everyone else opens the link, or taps **Play with friends** and types the code. The first person in is the **VIP**: they pick the settings (CPU players, starting tiles, pool, shortest word, what an invalid DONE costs), can remove players, and press **GO!**. Anyone who joins mid-round is dealt in next round. To play with people in the same house, everyone opens the address from section 4 on their phone.

- Press **GO!** to get your tiles (21 by default; in Solo pick 11–30 on the start screen).
- **Tap** a rack tile, then **tap** a spot on the grid to place it. Or **drag** it there.
- Tap or drag a placed tile to move it. Tap a placed tile, then tap the rack, to take it back. Drag it onto the rack works too.
- **Pan** by dragging empty space, **zoom** with a pinch or the mouse wheel, **double-tap** empty space to recenter.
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

**On a PC you can play with just the keyboard.** A blue cursor sits on the grid:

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

Running it on your own computer (sections 3–4) only works for people on your Wi-Fi. To play with anyone, anywhere, put it on a server on the internet. We use **Google Cloud Run**, which costs nothing at a few game nights a month; `HOSTING.md` explains why and what the limits are.

### How it works

- **One container holds the whole game.** The `Dockerfile` builds the React client, compiles it into the .NET server, and produces a single image. That server serves the web pages *and* runs the live games (over WebSockets) on port 8080. There's no database: rooms and games live in the server's memory.
- **So there must be exactly one server.** With two, a phone could land on a different server from its room. The deploy command sets `--max-instances 1`.
- **It sleeps when nobody plays.** Cloud Run starts the server on the first visit (a few seconds) and shuts it down about 15 minutes after the last player leaves. You're billed only while it runs, and that stays inside the free allowance.
- **Google builds it for you.** `gcloud run deploy --source .` uploads the repo and builds the image on Google's side; you don't need Docker installed.
- **Your address:** Cloud Run prints one like `https://tile-party-xxxxxxxxxx.us-central1.run.app`. Room codes, invite links and the TV's QR code all use whatever address people opened, so there's nothing to configure.
- **What a redeploy does:** it starts a new server, which **ends any games in progress**. Deploy when nobody is playing.

### First deploy (once)

1. Create a Google Cloud account at https://console.cloud.google.com. It asks for a card to set up a billing account; at this use nothing is charged, and step 7 makes sure you'd hear about it if anything ever were.
2. Create a project (top bar → project picker → **New project**). Note its **project ID** (for example `tile-party-123456`).
3. Install the Google Cloud command-line tool: https://cloud.google.com/sdk/docs/install. Then sign in and pick the project:

   ```bash
   gcloud auth login
   ```

   ```bash
   gcloud config set project <project-id>
   ```

4. Turn on the services it uses (once; takes a minute):

   ```bash
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
   ```

5. From the repo root, build and start it:

   ```bash
   gcloud run deploy tile-party --source . --region us-central1 --allow-unauthenticated --max-instances 1 --min-instances 0 --concurrency 1000 --timeout 3600 --cpu 1 --memory 512Mi
   ```

   If it asks to create an Artifact Registry repository, say yes. The first build takes several minutes, then it prints the address. Open it and start a game to check.

   What the settings mean: `--allow-unauthenticated` lets anyone open the link; `--max-instances 1` keeps one server; `--min-instances 0` lets it sleep (this is what makes it free); `--concurrency 1000` lets up to 1000 phones connect at once (each open game counts); `--timeout 3600` keeps connections open up to the 60-minute maximum.

6. Keep old images from piling up (they count against 0.5 GB of free storage). This keeps the latest 3:

   ```bash
   gcloud artifacts repositories set-cleanup-policies cloud-run-source-deploy --location us-central1 --policy deploy/artifact-cleanup.json --no-dry-run
   ```

7. Set a budget alert: in the console go to **Billing → Budgets & alerts → Create budget**, pick your project, set the amount to **$1**, and keep the default email alerts. A budget doesn't stop spending; it emails you, so you'd know right away if anything were ever charged.

### Shipping updates

Whenever `main` has changes you want live:

```bash
git checkout main
```

```bash
git pull
```

Then run the same `gcloud run deploy ...` command as in step 5. It remembers nothing you don't pass, so keep all the flags. You don't need to build the client yourself first: the container build does it.

### Checking on it

Recent server logs:

```bash
gcloud run services logs read tile-party --region us-central1
```

Its address and settings:

```bash
gcloud run services describe tile-party --region us-central1
```

If a new version misbehaves, open the service in the console (**Cloud Run → tile-party → Revisions**) and send all traffic to the previous revision.

### Your own domain (optional)

Cloud Run can serve a domain you own with a free certificate: **Cloud Run → Manage custom domains** in the console (not offered in every region; `us-central1` has it).

### Turning it off

To remove it for good:

```bash
gcloud run services delete tile-party --region us-central1
```

### Without Cloud Run

Any host that can run a container and allows WebSockets works the same way: build the image, run **one** copy, and send web traffic to port 8080. Try the image on your own computer first (needs Docker):

```bash
docker build -t tile-party .
```

```bash
docker run -p 8080:8080 tile-party
```

Then open http://localhost:8080.

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `Can't reach the game server` in the browser | The .NET server isn't running, or isn't on port 5080. Start it (step 3). |
| `Address already in use` | Something else is on port 5080 or 5173. Stop it, or change the port (section 8). |
| Blank page at http://localhost:5080 | You haven't built the client yet: `npm --prefix client run build`. Or use development mode. |
| Phone can't open the Network URL | Same Wi-Fi? Started with `dev:lan`? Check the firewall (section 4). |
| `dotnet: command not found` | Install the .NET 10 SDK, then open a new terminal so `PATH` updates. |
| Playwright says the browser is missing | Run `npx --prefix client playwright install chromium`. |
