import 'server-only';
import { firebaseConfig } from '@/firebase/config';
import { getAccessToken, verifyIdToken } from '@/lib/server-auth';

/**
 * AI requests each user can make per day (UTC). About what Google's free tier
 * allows the whole app, so it only stays free with an API key that has no billing.
 */
const DAILY_LIMIT = 500;

const DOCUMENTS = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

/**
 * Adds one to the user's count for today and returns the new count. Counts live
 * in aiUsage/{userId}, which firestore.rules gives no user access to.
 */
const countRequest = async (userId: string) => {
  const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const res = await fetch(`https://firestore.googleapis.com/v1/${DOCUMENTS}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await getAccessToken()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          transform: {
            document: `${DOCUMENTS}/aiUsage/${userId}`,
            fieldTransforms: [{ fieldPath: `day_${day}`, increment: { integerValue: '1' } }],
          },
        },
      ],
    }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Firestore returned ${res.status}: ${await res.text()}`);
  const { writeResults } = await res.json();
  return Number(writeResults[0].transformResults[0].integerValue);
};

/**
 * Every AI action must call this first: server actions are public endpoints, and
 * each AI request costs money. Returns why the request is refused, or null if it's allowed.
 */
export const checkAiAccess = async (idToken: unknown) => {
  const userId = await verifyIdToken(idToken);
  if (!userId) return 'Please sign in again to use AI features.';

  // Only Google Cloud has the service account that the count needs.
  if (!process.env.K_SERVICE) return null;
  try {
    if ((await countRequest(userId)) > DAILY_LIMIT) {
      return "You've reached today's limit for AI features. Please try again tomorrow.";
    }
  } catch (e) {
    // The user is signed in, so a broken counter shouldn't take the feature down.
    console.error('Failed to count AI request:', e);
  }
  return null;
};
