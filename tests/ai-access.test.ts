import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const verifyIdToken = vi.fn();
vi.mock('@/lib/server-auth', () => ({ verifyIdToken, getAccessToken: async () => 'token' }));
const { checkAiAccess } = await import('@/lib/ai-access');

const countIs = (count: number) =>
  vi.stubGlobal('fetch', async () =>
    Response.json({ writeResults: [{ transformResults: [{ integerValue: String(count) }] }] })
  );

beforeEach(() => vi.stubEnv('K_SERVICE', 'fitflow'));
afterEach(() => vi.unstubAllEnvs());

it('refuses anyone who is not signed in', async () => {
  verifyIdToken.mockResolvedValue(null);
  expect(await checkAiAccess('bad')).toMatch(/sign in/);
});

it('allows 500 requests a day and refuses the next', async () => {
  verifyIdToken.mockResolvedValue('user');
  countIs(500);
  expect(await checkAiAccess('good')).toBeNull();
  countIs(501);
  expect(await checkAiAccess('good')).toMatch(/limit/);
});
