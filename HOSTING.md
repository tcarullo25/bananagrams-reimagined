# Putting Tile Party online (free, on Google Cloud Run)

Cloud Run starts the server when someone opens the link and shuts it down about 15 minutes after
everyone leaves. At a few game nights a month that stays inside Google's free allowance (about 50 hours
of play a month), so it costs $0. Check https://cloud.google.com/run/pricing once when you sign up.

## Set it up (once, about 15 minutes)

1. Sign up at https://console.cloud.google.com and create a **project**. It asks for a card; nothing is
   charged at this use. Note the **project ID**.
2. Install the `gcloud` tool (https://cloud.google.com/sdk/docs/install), then:

   ```bash
   gcloud auth login
   gcloud config set project <project-id>
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
   ```

3. From the repo folder, deploy (say yes if it offers to create a repository):

   ```bash
   gcloud run deploy tile-party --source . --region us-central1 --allow-unauthenticated --max-instances 1 --min-instances 0 --concurrency 1000 --timeout 3600 --cpu 1 --memory 512Mi
   ```

   It takes a few minutes and ends by printing your link. Share that link; that's the game.

4. Keep old builds from filling the free storage:

   ```bash
   gcloud artifacts repositories set-cleanup-policies cloud-run-source-deploy --location us-central1 --policy deploy/artifact-cleanup.json --no-dry-run
   ```

5. In the console: **Billing → Budgets & alerts → Create budget**, $1, default alerts. Google then emails
   you if anything is ever charged.

**Don't change `--max-instances 1`.** Games live in the server's memory, so a second server would split
players up.

## Updating it

`git pull` on `main`, then run the step 3 command again. This ends any games in progress.

## Good to know

- The first visit after a quiet spell takes a few seconds while the server wakes.
- Players may see a brief "Reconnecting…" once an hour (Cloud Run's connection limit); the app rejoins
  by itself.
- The Solitaire leaderboard resets whenever the server sleeps.
- Being on https also turns on **Show on a TV**: in Chrome, with a Chromecast or Google TV on the same
  Wi-Fi, the lobby's button sends the TV screen straight to the TV (README section 6).
- Logs, if something's wrong: `gcloud run services logs read tile-party --region us-central1`
- To take it down: `gcloud run services delete tile-party --region us-central1`
