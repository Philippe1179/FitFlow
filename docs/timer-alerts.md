# Timer alerts

Phones suspend web apps in the background, so a timer in the page can't be relied on to announce the end of a rest. The server does it instead:

1. When a rest starts, the app calls `POST /api/timer-alerts` with the end time and the browser's push subscription.
2. The server creates a Cloud Tasks task in the `rest-timers` queue, scheduled for the end time.
3. Cloud Tasks calls `/api/timer-alerts/send`, which sends a web push. `public/sw.js` shows it.

Skipping the rest cancels the task. If the app is on screen for the last few seconds, the task is cancelled too, because the app plays its own sound. If this isn't set up, the app falls back to the older in-page notifications.

On iPhone, this needs iOS 16.4 or later and FitFlow added to the Home Screen.

## One-time setup

Do this **before** deploying, because the build needs the `VAPID_PRIVATE_KEY` secret to exist. In [Cloud Shell](https://shell.cloud.google.com/), signed in as an owner of the Firebase project, run `scripts/setup-timer-alerts.sh`.

If the site moves to another address, update `APP_URL` in `apphosting.yaml`.
