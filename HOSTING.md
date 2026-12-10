# Hosting Tile Party for friends (cheap and painless)

Short version: **deploy to Fly.io with the config already in this repo, then stop the machine when you
aren't playing.** Expect roughly $0–3 a month. The full command-by-command walkthrough is in the
"Deploying" section of `README.md`; this page is the decision guide and the money-saving tricks.

Prices below are from memory and change. Check https://fly.io/docs/about/pricing/ before you sign up.

## What the server needs

- **One instance only.** Rooms live in server memory, so two servers would split players across rooms.
- **WebSockets** (SignalR). Most hosts allow them.
- **Nothing else.** No database, no storage, no other services. A restart ends games in progress.

## Options

| Option | Cost | Always on? | Notes |
|---|---|---|---|
| **Fly.io** (recommended) | About $3/mo always-on; pennies if you stop it between games | Yes, or on demand | Config is ready (`fly.toml`, `Dockerfile`). Needs a credit card. |
| **Render, free tier** | $0 | No: sleeps after ~15 min idle, ~30–60 s to wake | Works with the Dockerfile. See "Render and your mahjong app" below. |
| **Your computer + Cloudflare Tunnel** | $0 | Only while your computer is on | No sign-up for hosting; you run `dotnet run`. |
| **Google Cloud Run** | Free tier, billing account required | Scales to zero | Set max instances to 1. More setup than Fly. |

## Fly.io: the plan

1. Do the "First deploy (once)" steps in `README.md` (account, `fly auth login`, pick an app name in
   `fly.toml`, `fly launch --copy-config --no-deploy`, `fly deploy`).
2. Your game is at `https://<app-name>.fly.dev`. Share that link; room codes and the TV's QR code work
   from whatever address people opened.

### What it costs

`fly.toml` asks for one `shared-cpu-1x` machine with 512 MB, kept running. That is about $3 a month at
the time of writing. 256 MB would be cheaper (about $2) but the .NET server may run short on memory with
several rooms going, so 512 MB is the safe default.

### Pay only when you play

A stopped Fly machine isn't billed for CPU and memory, only a few cents of disk. So:

```bash
fly machine list
```

Copy the machine ID from that list, then:

```bash
fly machine stop <machine-id>
```

Before game night:

```bash
fly machine start <machine-id>
```

Starting takes a few seconds. Do it a few minutes ahead and open the link once to check it loads.
`fly.toml` has `auto_start_machines = true`, so a visit to the link may also wake it, but don't count on
that for the first visit of the night.

If you play a few hours a month this costs well under a dollar.

### Updating

```bash
git checkout main && git pull && fly deploy
```

This restarts the server and ends games in progress, so deploy between game nights. Note that
`fly deploy` may leave the machine running; stop it again afterwards if you want.

### If something is wrong

```bash
fly status
```

```bash
fly logs
```

## Render and your mahjong app

You shouldn't need to upgrade just to add a second free web service: as far as I know, Render's free
tier is limited by total free instance hours per workspace (about 750 a month), not by a fixed number of
services, and free services sleep when idle so two rarely add up to that. Confirm on Render's pricing page
and in your workspace's usage before relying on it. If you do use it, the cost is the sleep and wake-up
delay described above, and the tier's limits could change under you.

If you'd rather keep the games on separate accounts or workspaces, use Fly for this one.

## Not yet decided

- A custom domain (optional, about $10–15 a year; Fly can serve it with a free certificate).
- Whether the leaderboard should survive deploys. See "Keeping the leaderboard between deploys" in
  `README.md` (a small Fly volume, which costs a few cents a month).
