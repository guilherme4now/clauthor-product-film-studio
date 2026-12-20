import { afterEach, describe, expect, it, vi } from 'vitest';
import { STANDARD_ALBUM_TEST_EMAILS } from '../lib/billing/album-test-pricing';

const db = vi.hoisted(() => ({ email: '', roles: [] as Array<{role:string}>, writes: 0 }));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: db.roles }) }) }) }),
      insert: async () => { db.writes++; },
    }),
    auth: { admin: { getUserById: async () => ({ data: { user: { email: db.email } } }) } },
  }),
}));
vi.mock('@/lib/billing/album-only-access.server', () => ({ readAlbumOnlyAccess: async () => false }));
import { isDemoTesterEmail, readAlbumLaunchRestricted, resolveServerWorkspaceAccess } from '../lib/auth/tester-access.server';

afterEach(() => { vi.unstubAllEnvs(); db.roles=[]; db.writes=0; });
describe('standard test accounts are regular customers', () => {
  it.each(STANDARD_ALBUM_TEST_EMAILS)('%s remains album-only without extended access', async (email) => {
    // An accidental operator config must not enable full-demo capabilities.
    vi.stubEnv('DEMO_TESTER_EMAILS', STANDARD_ALBUM_TEST_EMAILS.join(','));
    db.email=email;
    expect(isDemoTesterEmail(email)).toBe(false);
    expect(await readAlbumLaunchRestricted('simulated-user')).toBe(true);
    const access=await resolveServerWorkspaceAccess('simulated-user',email);
    expect(access).toMatchObject({role:'member', isAdmin:false, isDemoTester:false, albumOnly:true, canAccessAllTeams:false, canTestDevelopmentFeatures:false, canAccessLibrary:false, dataIsolation:'owner_only'});
    expect(db.writes).toBe(0);
  });
  it('preserves existing privileged demo configuration', () => {
    expect(isDemoTesterEmail('demo@clauthor.com')).toBe(true);
  });
});
