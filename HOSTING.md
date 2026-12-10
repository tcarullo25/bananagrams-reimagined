# Hosting Tile Party for free (Google Cloud Run)

Short version: **run it on Google Cloud Run, which sleeps when nobody is playing and wakes on the first
visit.** At a few game nights a month that stays inside Google's free allowance, so it costs $0. Anyone
with the link can play whenever they like; nobody's computer has to be on.

The step-by-step commands are in section 9 of `README.md`. This page explains the choice and the limits.

Free allowances change. Check https://cloud.google.com/run/pricing and
https://cloud.google.com/free before relying on the numbers below.

## Why Cloud Run

| Option | Why not (or why) |
|---|---|
| **Cloud Run** (chosen) | Free at this use. Wakes in a few seconds. Full CPU while people play, so CPU opponents think at normal speed. |
| Render free tier | Its 750 free hours a month are shared by the whole account, and the mah-jongg app (kept awake by UptimeRobot) already uses nearly all of them. Wakes in about a minute, with 0.1 CPU. A second account to get more free hours is a gray area under Render's acceptable-use policy. |
| Fly.io | About $3 a month; no free tier any more. |
| Your own computer + a tunnel | Free, but only works while that computer is on. |

## What the server needs

- **One instance only.** Rooms live in server memory, so a second copy would split players across rooms.
  The deploy command sets `--max-instances 1`.
- **WebSockets** (SignalR). Cloud Run supports them.
- **Nothing else.** No database, no storage.

## What "free" means here

Cloud Run bills an instance only while it has a request or an open connection. Every phone and TV in a
game keeps a connection open, so **the server runs (and counts against the allowance) while anyone has
the game open**, and shuts down about 15 minutes after the last one leaves.

The free allowance is roughly **180,000 CPU-seconds a month: about 50 hours of play** with the
1-CPU, 512 MB setup used here. A few game nights use a small part of it.

The one way to run past it is a tab left open for days (a TV on the lobby, a forgotten browser tab). Two
guards stop that:

- The server closes any room after 4 hours, and the app then disconnects.
- A tab that isn't in a room disconnects after Cloud Run's hourly connection cut-off instead of
  reconnecting. It reconnects by itself when someone starts or joins a game.

So a forgotten tab costs at most a few hours. As a last line of defence, set the **$1 budget alert**
(README section 9): Google emails you if anything is ever charged.

Small extras that also fit in the free tiers: building the image (Cloud Build), storing it (Artifact
Registry, 0.5 GB free; the cleanup policy in `deploy/artifact-cleanup.json` keeps only the latest few) and
the uploaded source (Cloud Storage).

## What you give up

- **First visit after a quiet spell waits a few seconds** while the server starts.
- **A brief "Reconnecting…" once an hour per player.** Cloud Run ends each connection after at most 60
  minutes. The app reconnects and rejoins the room by itself.
- **The Solitaire leaderboard resets** whenever the server shuts down (after ~15 idle minutes) or you
  deploy. Cloud Run has no lasting disk. Keeping it would need storage hooked up: a possible later step.
- **A deploy ends games in progress.** Deploy when nobody is playing.
