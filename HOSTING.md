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

Once automatic deploys are set up (below), every push to `main` deploys itself. Otherwise: `git pull` on
`main`, then run the step 3 command again. Either way, a deploy ends any games in progress.

## Automatic deploys

`.github/workflows/deploy.yml` runs on every push to `main` (and from the Actions tab → "Test and deploy" →
Run workflow): it runs all the tests (.NET, Vitest, Playwright) and, only if they pass, runs the step 3
command. It's free (GitHub doesn't charge public repos; the build uses the same Google free allowance as a
deploy by hand). No key is stored on GitHub: Google trusts this repo's `main` branch directly, only to deploy.

A push that changes nothing in the app (notes, tests) skips the deploy: the workflow compares with the commit
that's live (the service's `commit-sha` label) and only rebuilds when `src/`, `data/`, `client/` (not its tests),
the `Dockerfile` or the workflow changed. Each deploy costs a build and a stored image, and restarts the server,
which ends games in progress. Running the workflow by hand always deploys.

One-time setup, on your computer after steps 1–3:

1. From the repo folder: `bash deploy/setup-github-deploy.sh <project-id>`. It creates a `github-deploy`
   account that can only deploy, and tells Google to trust GitHub's sign-in for this repo's `main`.
2. It prints two values. On GitHub: repo → **Settings → Secrets and variables → Actions → Variables** tab →
   add `GCP_WORKLOAD_IDENTITY_PROVIDER` and `GCP_SERVICE_ACCOUNT` with those values.
3. Actions tab → "Test and deploy" → **Run workflow** to check it works.

Until the two variables are set, the workflow only runs the tests. To pause auto deploys, delete either
variable (or disable the workflow in the Actions tab). A failed run emails you (GitHub's default).

## Good to know

- The first visit after a quiet spell takes a few seconds while the server wakes.
- Players may see a brief "Reconnecting…" once an hour (Cloud Run's connection limit); the app rejoins
  by itself.
- The Solitaire leaderboard resets whenever the server sleeps.
- Data sent out is free up to 1 GiB a month (North America), then about $0.12 per GiB. Measured: a full
  30-player hour with a TV is roughly 15–20 MB (plus ~0.3 MB per phone's first visit), a 4-player hour far
  less, so the free server hours run out before the free data does. The Cloud console's Billing page shows
  the month's usage.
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
