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

   If `services enable` says billing isn't found, link the project to a billing account first
   (`gcloud billing accounts list`, then `gcloud billing projects link <project-id> --billing-account <ID>`).

   New projects also need to let the build use the project's default service account
   (`<project-number>` is on the console's project dashboard, or `gcloud projects describe <project-id>`):

   ```bash
   gcloud projects add-iam-policy-binding <project-id> --member serviceAccount:<project-number>-compute@developer.gserviceaccount.com --role roles/run.builder --condition None
   ```

   Without it the deploy stops with "the default service account is missing required IAM permissions".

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

## Your own domain (optional)

Cloud Run picks the app by the domain name in each request, so register the domain with Cloud Run
first; pointing DNS at the `run.app` address alone doesn't work. The mapping is free (Google labels it
preview); a domain is ~$10/yr.

1. Verify you own it (opens Search Console; add the TXT record it gives you at your DNS provider):

   ```bash
   gcloud domains verify yourdomain.com
   ```

2. Map it (a subdomain like `play.` is simplest):

   ```bash
   gcloud beta run domain-mappings create --service tile-party --domain play.yourdomain.com --region us-central1
   ```

3. Add the records it prints at your DNS provider: a subdomain gets one CNAME to `ghs.googlehosted.com`;
   a bare `yourdomain.com` gets several A and AAAA records. **On Cloudflare, set them to "DNS only"
   (grey cloud)**: proxied, Google can't issue the certificate.
4. Wait 15–60 minutes for HTTPS. Check with
   `gcloud beta run domain-mappings describe --domain play.yourdomain.com --region us-central1`
   (ready when it shows `CertificateProvisioned: True`). The `run.app` link keeps working too.
