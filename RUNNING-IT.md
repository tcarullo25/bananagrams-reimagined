# Running Tile Party on your own (no Claude needed)

The game runs by itself on Google Cloud Run and should cost $0. This page is what to check, and what to do
if something goes wrong. Full setup details are in HOSTING.md.

## Once, now

- [ ] **$1 budget alert.** Cloud console → Billing → Budgets & alerts → Create budget → $1, default alerts.
      Google then emails you if anything is ever charged.
- [ ] **Not on a free trial.** Cloud console → Billing → Overview. If it says "Free trial", click **Activate**
      or **Upgrade** before the trial ends. Otherwise Google pauses the project and the game goes offline.
      Upgrading charges nothing by itself; the always-free allowance still applies.
- [ ] **Keep the GitHub repo public.** GitHub Actions (the tests and deploy) are free only for public repos.

## Once a month (2 minutes)

- Cloud console → Billing → Reports: the month's cost should read $0.00.
- If it isn't: see "If Google emails you" below.

## If Google emails you about a charge

Most likely the game got heavy use (the free allowance is about 50 hours of play a month). Options:

- **Take it down:** Cloud console → Cloud Run → tile-party → **Delete** (or
  `gcloud run services delete tile-party --region us-central1`). Bring it back later with HOSTING.md step 3,
  or GitHub → Actions → "Test and deploy" → Run workflow.
- Check there isn't a second service or old images piling up: Cloud Run should list only `tile-party`;
  Artifact Registry → `cloud-run-source-deploy` should hold about 3 images (cleanup keeps the latest 3).

## If the game doesn't load or acts up

1. Wait 10 seconds and reload: the first visit after a quiet spell wakes the server.
2. Read the errors: Cloud console → Cloud Run → tile-party → **Logs**
   (or `gcloud run services logs read tile-party --region us-central1`).
3. Restart it: GitHub → Actions → "Test and deploy" → **Run workflow** (redeploys the current `main`;
   ends any games in progress).
4. Roll back a bad change: Cloud console → Cloud Run → tile-party → **Revisions** → pick an older one →
   **Manage traffic** → send 100% to it.

## If GitHub emails "workflow failed"

A push to `main` failed its tests, so it was **not** deployed; the live game is unchanged. Either fix it or
revert the commit (GitHub → the commit → Revert). Nothing is charged for a failed run.

## Changing the game later

Every push to `main` tests and deploys automatically. A push that only touches notes or tests skips the deploy.
Commands for running it on your computer are in README.md. If you pick up an AI helper again, point it at
CLAUDE.md first: it holds the whole project's notes and decisions.

## Things that will need attention eventually (not urgent)

- **Node 22** (used to build the client) leaves support in April 2027. If GitHub's builds start failing
  then, change `node-version: 22` in `.github/workflows/deploy.yml` and `node:22-alpine` in `Dockerfile` to 24.
- **.NET 10** is supported until November 2028.
- The Solitaire leaderboard resets whenever the server sleeps. That's expected, not a bug.
