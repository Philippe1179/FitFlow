import { randomUUID } from 'node:crypto';
import {
  alertSchema,
  createAlertTask,
  deleteAlertTask,
  getUserId,
  getVapidKeys,
  isConfigured,
} from '@/lib/timer-alerts';

export const dynamic = 'force-dynamic';

const MAX_DELAY_MS = 60 * 60 * 1000;

const error = (message: string, status: number) => Response.json({ error: message }, { status });

/** The public key browsers need to subscribe to push. */
export async function GET() {
  if (!isConfigured) return error('Timer alerts are not set up.', 503);
  return Response.json({ publicKey: getVapidKeys().publicKey });
}

/** Schedules an alert for when a timer ends. */
export async function POST(request: Request) {
  if (!isConfigured) return error('Timer alerts are not set up.', 503);
  const userId = await getUserId(request);
  if (!userId) return error('Sign in first.', 401);

  const parsed = alertSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error('Invalid alert.', 400);
  const delay = parsed.data.endsAt - Date.now();
  if (delay <= 0 || delay > MAX_DELAY_MS) return error('Invalid end time.', 400);

  // The user id prefix is what lets DELETE check who owns the alert.
  const id = `${userId}-${randomUUID()}`;
  try {
    await createAlertTask(id, parsed.data);
  } catch (e) {
    console.error('Failed to schedule timer alert:', e);
    return error('Could not schedule the alert.', 502);
  }
  return Response.json({ id });
}

/** Cancels an alert, for example when the user skips the rest. */
export async function DELETE(request: Request) {
  if (!isConfigured) return error('Timer alerts are not set up.', 503);
  const userId = await getUserId(request);
  if (!userId) return error('Sign in first.', 401);

  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id.startsWith(`${userId}-`) || !/^[\w-]+$/.test(id)) return error('Unknown alert.', 404);
  try {
    await deleteAlertTask(id);
  } catch (e) {
    console.error('Failed to cancel timer alert:', e);
    return error('Could not cancel the alert.', 502);
  }
  return new Response(null, { status: 204 });
}
