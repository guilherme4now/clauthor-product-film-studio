import { isStandardAlbumTestEmail } from '@/lib/billing/album-test-pricing';
import { isAlbumLaunchRestricted, ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import { readAlbumOnlyAccess } from '@/lib/billing/album-only-access.server';
import { createServiceClient } from '@/lib/backend/clients.server';

export type WorkspaceAccessRole = 'admin' | 'demo_tester' | 'member';

export type WorkspaceCapabilities = {
  role: WorkspaceAccessRole;
  isAdmin: boolean;
  albumOnly: boolean;
  isDemoTester: boolean;
  canAccessChat: boolean;
  canAccessAllTeams: boolean;
  canSearchTeams: boolean;
  canUseAdTeam: boolean;
  canAccessLibrary: boolean;
  canManageLibrary: boolean;
  canTestDevelopmentFeatures: boolean;
  dataIsolation: 'owner_only';
  email: string | null;
};

const DEFAULT_DEMO_TESTER_EMAILS = ['demo@clauthor.com'];

function getConfiguredDemoEmails(): Set<string> {
  const raw = process.env.DEMO_TESTER_EMAILS ?? '';
  const extra = raw
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_DEMO_TESTER_EMAILS, ...extra]);
}

/** Pure server check for whether an authenticated email holds demo tester privileges. */
export function isDemoTesterEmail(email?: string | null): boolean {
  // These identities simulate ordinary public customers even if an operator
  // also lists them in DEMO_TESTER_EMAILS: they get pricing only, not privileges.
  if (!email || isStandardAlbumTestEmail(email)) return false;
  return getConfiguredDemoEmails().has(email.trim().toLowerCase());
}

/** Server-authoritative launch restriction. Never trust browser flags or profile roles. */
export async function readAlbumLaunchRestricted(userId: string): Promise<boolean> {
  if (!ALBUM_LAUNCH_ONLY) return false;
  const db = createServiceClient();
  const [roles, user] = await Promise.all([
    db.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').limit(1),
    db.auth.admin.getUserById(userId),
  ]);
  if (roles.error || user.error || !user.data?.user) throw new Error('Não foi possível verificar seu acesso.');
  return isAlbumLaunchRestricted(Boolean(roles.data?.length), isDemoTesterEmail(user.data.user.email));
}

/** Builds explicit capability flags while preserving strict per-user data isolation. */
export function buildWorkspaceCapabilities(params: {
  email?: string | null;
  isAdmin: boolean;
}): WorkspaceCapabilities {
  const isDemoTester = !params.isAdmin && isDemoTesterEmail(params.email);
  const role: WorkspaceAccessRole = params.isAdmin
    ? 'admin'
    : isDemoTester
      ? 'demo_tester'
      : 'member';

  return {
    role,
    isAdmin: params.isAdmin,
    albumOnly: false,
    isDemoTester,
    canAccessChat: true,
    canAccessAllTeams: params.isAdmin || isDemoTester,
    canSearchTeams: true,
    canUseAdTeam: true,
    canAccessLibrary: true,
    canManageLibrary: true,
    canTestDevelopmentFeatures: params.isAdmin || isDemoTester,
    dataIsolation: 'owner_only',
    email: params.email ?? null,
  };
}

/** Resolves authenticated user capabilities on the server and records auditable demo access. */
export async function resolveServerWorkspaceAccess(
  userId: string,
  claimsEmail?: string | null,
): Promise<WorkspaceCapabilities> {
  const admin = createServiceClient();

  let email = claimsEmail ?? null;
  if (!email) {
    try {
      const { data } = await admin.auth.admin.getUserById(userId);
      email = data?.user?.email ?? null;
    } catch {
      email = null;
    }
  }

  const { data: roleRows } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .limit(1);

  const isAdmin = Array.isArray(roleRows) && roleRows.length > 0;
  const capabilities = buildWorkspaceCapabilities({ email, isAdmin });

  if (!capabilities.isAdmin && !capabilities.isDemoTester) {
    capabilities.albumOnly = isAlbumLaunchRestricted(capabilities.isAdmin, capabilities.isDemoTester) || await readAlbumOnlyAccess(userId);
    if (capabilities.albumOnly) {
      capabilities.canAccessChat = false;
      capabilities.canSearchTeams = false;
      capabilities.canUseAdTeam = false;
      capabilities.canAccessLibrary = false;
      capabilities.canManageLibrary = false;
    }
  }

  if (capabilities.isDemoTester) {
    // Auditable server-side record (throttled to avoid noisy duplicate logs within 12h)
    try {
      const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
      const { data: recent } = await admin
        .from('audit_logs')
        .select('id')
        .eq('user_id', userId)
        .eq('event_type', 'demo_tester_access_granted')
        .gte('created_at', twelveHoursAgo)
        .limit(1);

      if (!recent || recent.length === 0) {
        await admin.from('audit_logs').insert({
          user_id: userId,
          event_type: 'demo_tester_access_granted',
          metadata: {
            role: 'demo_tester',
            email,
            dataIsolation: 'owner_only',
            grantedFeatures: [
              'chat',
              'all_teams',
              'ad_team',
              'library',
              'development_features',
            ],
          } as unknown as never,
        });
      }
    } catch (err) {
      console.error('[tester-access-audit]', err);
    }
  }

  return capabilities;
}
