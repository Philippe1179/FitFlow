import 'server-only';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { firebaseConfig } from '@/firebase/config';

const PROJECT_ID = firebaseConfig.projectId;

const jwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

/** Returns the id of the user a Firebase ID token belongs to, or null if it isn't valid. */
export const verifyIdToken = async (token: unknown) => {
  if (typeof token !== 'string') return null;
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

/** Access token for the App Hosting service account, from the metadata server. */
export const getAccessToken = async () => {
  const res = await fetch(
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
    { headers: { 'Metadata-Flavor': 'Google' }, cache: 'no-store' }
  );
  if (!res.ok) throw new Error(`Metadata server returned ${res.status}`);
  return (await res.json()).access_token as string;
};
