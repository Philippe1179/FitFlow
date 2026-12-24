import { sendNotification } from 'web-push';
import { alertSchema, appUrl, getVapidKeys, isConfigured, isSignedByUs } from '@/lib/timer-alerts';

export const dynamic = 'force-dynamic';

/** An alert later than this would only confuse, so it is dropped. */
const MAX_LATE_MS = 60 * 1000;

/** Called by Cloud Tasks when a timer ends. Any non-2xx response makes it retry. */
export async function POST(request: Request) {
  if (!isConfigured) return new Response(null, { status: 503 });

  const body = await request.text();
  if (!isSignedByUs(body, request.headers.get('x-timer-signature'))) {
    return new Response(null, { status: 403 });
  }

  const { subscription, title, body: text, endsAt } = alertSchema.parse(JSON.parse(body));
  if (Date.now() - endsAt > MAX_LATE_MS) return new Response(null, { status: 204 });

  try {
    await sendNotification(subscription, JSON.stringify({ title, body: text }), {
      TTL: 60,
      urgency: 'high',
      timeout: 10_000,
      vapidDetails: { subject: appUrl!, ...getVapidKeys() },
    });
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    console.error('Failed to send timer alert:', status ?? e);
    // Rejected for good (for example, the user turned notifications off): don't retry.
    if (status && status >= 400 && status < 500 && status !== 429) {
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 204 });
}
