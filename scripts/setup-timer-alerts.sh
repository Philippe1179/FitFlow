#!/usr/bin/env bash
# One-time Google Cloud setup for timer alerts. Safe to run again.
# Run it in Cloud Shell as an owner of the Firebase project: see docs/timer-alerts.md.
set -euo pipefail

PROJECT=studio-9772986985-4b343
REGION=us-central1
BACKEND=studio
QUEUE=rest-timers
SECRET=VAPID_PRIVATE_KEY

echo "Turning on the APIs..."
gcloud services enable cloudtasks.googleapis.com secretmanager.googleapis.com --project "$PROJECT"

if ! gcloud tasks queues describe "$QUEUE" --location "$REGION" --project "$PROJECT" >/dev/null 2>&1; then
  echo "Creating the task queue..."
  gcloud tasks queues create "$QUEUE" --location "$REGION" --project "$PROJECT" --max-attempts 3
fi

# The account the app runs as, which needs to add and cancel tasks.
ACCOUNT=$(gcloud run services describe "$BACKEND" --region "$REGION" --project "$PROJECT" \
  --format 'value(spec.template.spec.serviceAccountName)')
for ROLE in roles/cloudtasks.enqueuer roles/cloudtasks.taskDeleter; do
  echo "Granting $ROLE to $ACCOUNT..."
  gcloud tasks queues add-iam-policy-binding "$QUEUE" --location "$REGION" --project "$PROJECT" \
    --member "serviceAccount:$ACCOUNT" --role "$ROLE" >/dev/null
done

# Never replace an existing key: that would cut off everyone already subscribed.
if ! gcloud secrets describe "$SECRET" --project "$PROJECT" >/dev/null 2>&1; then
  echo "Creating the notification key..."
  gcloud secrets create "$SECRET" --project "$PROJECT" --replication-policy automatic
fi
if [ -z "$(gcloud secrets versions list "$SECRET" --project "$PROJECT" --filter state=enabled --format 'value(name)')" ]; then
  node -e '
    const ecdh = require("crypto").createECDH("prime256v1");
    ecdh.generateKeys();
    const key = Buffer.alloc(32);
    const raw = ecdh.getPrivateKey();
    raw.copy(key, 32 - raw.length);
    process.stdout.write(key.toString("base64url"));
  ' | gcloud secrets versions add "$SECRET" --project "$PROJECT" --data-file=- >/dev/null
fi
npx --yes firebase-tools apphosting:secrets:grantaccess "$SECRET" --backend "$BACKEND" \
  --location "$REGION" --project "$PROJECT"

echo "Done. The app can be deployed with timer alerts now."
