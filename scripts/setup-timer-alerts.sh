#!/usr/bin/env bash
# One-time Google Cloud setup for timer alerts. Safe to run again.
# Run it in Cloud Shell as an owner of the Firebase project: see docs/timer-alerts.md.
set -euo pipefail

PROJECT=studio-9772986985-4b343
REGION=us-central1
BACKEND=studio
QUEUE=rest-timers
SECRET=VAPID_PRIVATE_KEY

# Fail instead of asking, since questions would read this script as the answer
# when it is piped into bash.
export CLOUDSDK_CORE_DISABLE_PROMPTS=1 CLOUDSDK_CORE_PROJECT="$PROJECT"

queue_exists() {
  gcloud tasks queues describe "$QUEUE" --location "$REGION" >/dev/null 2>&1
}

create_queue() {
  # A newly enabled API can take a few minutes to start answering.
  local attempt error
  for attempt in $(seq 1 20); do
    if queue_exists; then return; fi
    if error=$(gcloud tasks queues create "$QUEUE" --location "$REGION" --max-attempts 3 2>&1); then return; fi
    if [[ "$error" != *SERVICE_DISABLED* && "$error" != *"has not been used in project"* ]]; then break; fi
    echo "  Google is still turning on Cloud Tasks. Trying again in 15 seconds ($attempt/20)..."
    sleep 15
  done
  echo "$error" >&2
  return 1
}

grant_secret() { # role, service account
  gcloud secrets add-iam-policy-binding "$SECRET" --member "serviceAccount:$2" --role "$1" >/dev/null
}

main() {
  echo "Turning on the APIs..."
  gcloud services enable cloudtasks.googleapis.com secretmanager.googleapis.com

  echo "Creating the task queue..."
  create_queue

  # The account the app runs as, which needs to add and cancel tasks.
  local account number role
  account=$(gcloud run services describe "$BACKEND" --region "$REGION" \
    --format 'value(spec.template.spec.serviceAccountName)')
  number=$(gcloud projects describe "$PROJECT" --format 'value(projectNumber)')
  for role in roles/cloudtasks.enqueuer roles/cloudtasks.taskDeleter; do
    echo "Granting $role to $account..."
    gcloud tasks queues add-iam-policy-binding "$QUEUE" --location "$REGION" \
      --member "serviceAccount:$account" --role "$role" >/dev/null
  done

  # Never replace an existing key: that would cut off everyone already subscribed.
  if ! gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
    echo "Creating the notification key..."
    gcloud secrets create "$SECRET" --replication-policy automatic
  fi
  if [ -z "$(gcloud secrets versions list "$SECRET" --filter state=enabled --format 'value(name)')" ]; then
    node -e '
      const ecdh = require("crypto").createECDH("prime256v1");
      ecdh.generateKeys();
      const key = Buffer.alloc(32);
      const raw = ecdh.getPrivateKey();
      raw.copy(key, 32 - raw.length);
      process.stdout.write(key.toString("base64url"));
    ' | gcloud secrets versions add "$SECRET" --data-file=- >/dev/null
  fi

  # The same access that `firebase apphosting:secrets:grantaccess` gives.
  echo "Letting the app read the notification key..."
  grant_secret roles/secretmanager.secretAccessor "$account"
  grant_secret roles/secretmanager.viewer "$account"
  grant_secret roles/secretmanager.secretVersionManager \
    "service-$number@gcp-sa-firebaseapphosting.iam.gserviceaccount.com"

  echo "Done. The app can be deployed with timer alerts now."
}

main
