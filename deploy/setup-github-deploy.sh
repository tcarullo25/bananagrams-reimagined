#!/usr/bin/env bash
# One-time setup for automatic deploys (HOSTING.md, "Automatic deploys").
# Lets this repo's GitHub workflow (.github/workflows/deploy.yml) deploy to Cloud Run without any stored
# key: Google trusts GitHub's sign-in for this one repo's main branch only, and only to deploy.
# Run it on your own computer, logged in with gcloud, from the repo folder:
#   bash deploy/setup-github-deploy.sh <project-id>
# Safe to run twice: steps that already exist are skipped.
set -euo pipefail

PROJECT_ID="${1:?Usage: bash deploy/setup-github-deploy.sh <project-id>}"
REPO="tcarullo25/bananagrams-reimagined"
POOL="github"
PROVIDER="tile-party"
SA_NAME="github-deploy"
SA="$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
COMPUTE_SA="$PROJECT_NUMBER-compute@developer.gserviceaccount.com"

echo "== Turning on the APIs GitHub's sign-in needs"
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com --project "$PROJECT_ID"

echo "== Deploy account $SA"
gcloud iam service-accounts describe "$SA" --project "$PROJECT_ID" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "$SA_NAME" --project "$PROJECT_ID" --display-name "GitHub deploy (Tile Party)"

# What `gcloud run deploy --source` needs, and nothing more.
for role in roles/run.sourceDeveloper roles/logging.viewer roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$SA" --role "$role" \
    --condition None --quiet >/dev/null
done
# Cloud Run runs the app as the default compute account; the deployer must be allowed to hand it that.
gcloud iam service-accounts add-iam-policy-binding "$COMPUTE_SA" --project "$PROJECT_ID" \
  --member "serviceAccount:$SA" --role roles/iam.serviceAccountUser --quiet >/dev/null

echo "== Trusting GitHub for $REPO (main branch only)"
gcloud iam workload-identity-pools describe "$POOL" --project "$PROJECT_ID" --location global >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create "$POOL" --project "$PROJECT_ID" --location global --display-name "GitHub"
gcloud iam workload-identity-pools providers describe "$PROVIDER" --project "$PROJECT_ID" --location global \
    --workload-identity-pool "$POOL" >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" --project "$PROJECT_ID" --location global \
    --workload-identity-pool "$POOL" --display-name "Tile Party repo" \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition "assertion.repository == '$REPO' && assertion.ref == 'refs/heads/main'"
gcloud iam service-accounts add-iam-policy-binding "$SA" --project "$PROJECT_ID" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO" \
  --quiet >/dev/null

PROVIDER_PATH="projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER"
cat <<EOF

Done. Last step: on GitHub, open the repo → Settings → Secrets and variables → Actions → Variables tab,
and add these two repository variables (they're not secret):

  GCP_WORKLOAD_IDENTITY_PROVIDER = $PROVIDER_PATH
  GCP_SERVICE_ACCOUNT            = $SA

Then Actions → "Test and deploy" → Run workflow, to deploy main right away.
EOF
