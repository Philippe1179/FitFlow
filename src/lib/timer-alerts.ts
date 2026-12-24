import 'server-only';
import { createECDH, createHmac, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { firebaseConfig } from '@/firebase/config';

/**
 * Phones suspend a web app soon after the user leaves it, so the app can't
 * reliably announce the end of its own rest timer. Instead, a Cloud Tasks task
 * calls /api/timer-alerts/send when the timer ends, and that sends a web push.
 * Setup steps are in docs/timer-alerts.md.
 */
const PROJECT_ID = firebaseConfig.projectId;
const QUEUE_PATH = `projects/${PROJECT_ID}/locations/us-central1/queues/rest-timers`;
const TASKS_API = 'https://cloudtasks.googleapis.com/v2';

const privateKey = process.env.VAPID_PRIVATE_KEY;
export const appUrl = process.env.APP_URL;
export const isConfigured = Boolean(privateKey && appUrl);

/** The VAPID key pair, with the public half derived so only one secret is stored. */
export const getVapidKeys = () => {
  if (!privateKey) throw new Error('VAPID_PRIVATE_KEY is not set');
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
  return { privateKey, publicKey: ecdh.getPublicKey().toString('base64url') };
};

// The server posts to whatever endpoint the client supplies, so only accept
// the browsers' own push services.
const PUSH_HOSTS = [
  'push.apple.com',
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'notify.windows.com',
];
const isPushEndpoint = (value: string) => {
  try {
    const { protocol, hostname, port } = new URL(value);
    return (
      protocol === 'https:' &&
      port === '' &&
      PUSH_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
};

export const alertSchema = z.object({
  endsAt: z.number().int(),
  title: z.string().min(1).max(100),
  body: z.string().max(200),
  subscription: z.object({
    endpoint: z.string().max(2000).refine(isPushEndpoint, 'Unknown push service'),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
  }),
});
export type TimerAlert = z.infer<typeof alertSchema>;

const jwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

/** Returns the signed-in user's id, or null if the request has no valid Firebase ID token. */
export const getUserId = async (request: Request) => {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });
    return payload.sub || null;
  } catch {
    return null;
  }
};

const sign = (body: string) =>
  createHmac('sha256', getVapidKeys().privateKey).update(`timer-alert:${body}`).digest();

/** True if the body was signed by this server when it created the task. */
export const isSignedByUs = (body: string, signature: string | null) => {
  const given = Buffer.from(signature ?? '', 'hex');
  const expected = sign(body);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/** Access token for the App Hosting service account, from the metadata server. */
const getAccessToken = async () => {
  const res = await fetch(
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
    { headers: { 'Metadata-Flavor': 'Google' }, cache: 'no-store' }
  );
  if (!res.ok) throw new Error(`Metadata server returned ${res.status}`);
  return (await res.json()).access_token as string;
};

export const createAlertTask = async (taskId: string, alert: TimerAlert) => {
  const body = JSON.stringify(alert);
  const res = await fetch(`${TASKS_API}/${QUEUE_PATH}/tasks`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await getAccessToken()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      task: {
        name: `${QUEUE_PATH}/tasks/${taskId}`,
        scheduleTime: new Date(alert.endsAt).toISOString(),
        httpRequest: {
          url: `${appUrl}/api/timer-alerts/send`,
          httpMethod: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Timer-Signature': sign(body).toString('hex'),
          },
          body: Buffer.from(body).toString('base64'),
        },
      },
    }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Cloud Tasks returned ${res.status}: ${await res.text()}`);
};

export const deleteAlertTask = async (taskId: string) => {
  const res = await fetch(`${TASKS_API}/${QUEUE_PATH}/tasks/${taskId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${await getAccessToken()}` },
    cache: 'no-store',
  });
  // 404 means the alert has already gone out.
  if (!res.ok && res.status !== 404) {
    throw new Error(`Cloud Tasks returned ${res.status}: ${await res.text()}`);
  }
};
