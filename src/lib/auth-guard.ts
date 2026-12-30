
import { useEffect, useState } from 'react';
import { useRouter } from '@/lib/next-compat/navigation';
import { supabase } from '@/lib/supabase';

export type UserRole = 'member' | 'admin' | null;
export type AuthState = 'loading' | 'unauthenticated' | 'authenticated' | 'mfa_required';

export interface AuthResult {
  state: AuthState;
  userId: string | null;
  role: UserRole;
  onboardingCompleted: boolean | null;
}

export const EMPTY_AUTH: AuthResult = {
  state: 'loading',
  userId: null,
  role: null,
  onboardingCompleted: null,
};

let cachedAuth: { result: AuthResult; ts: number } | null = null;
const AUTH_CACHE_TTL_MS = 60_000;

if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'MFA_CHALLENGE_VERIFIED') {
      cachedAuth = null;
    }
  });
}

function getFreshCachedAuth(): AuthResult | null {
  if (!cachedAuth) return null;
  if (Date.now() - cachedAuth.ts > AUTH_CACHE_TTL_MS) return null;
  return cachedAuth.result;
}

/**
 * Loads session + profile and returns the auth state.
 * Does NOT redirect — callers decide what to do with the result.
 */
export async function resolveAuth(): Promise<AuthResult> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    cachedAuth = null;
    return { state: 'unauthenticated', userId: null, role: null, onboardingCompleted: null };
  }
  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError || !assurance) {
    cachedAuth = null;
    throw new Error('account_assurance_unavailable');
  }
  if (assurance.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2') {
    cachedAuth = null;
    return { state: 'mfa_required', userId: null, role: null, onboardingCompleted: null };
  }
  const userId = sessionData.session.user.id;
  const { data: profile } = await supabase
    .from('company_profiles')
    .select('role, onboarding_completed')
    .eq('id', userId)
    .maybeSingle();

  // The profile column is a mirror, not the authority for admin privileges.
  const roleCheck = profile?.role === 'admin'
    ? await supabase.rpc('has_role', { _user_id: userId, _role: 'admin' })
    : null;
  const result: AuthResult = {
    state: 'authenticated',
    userId,
    role: roleCheck?.data === true && !roleCheck.error ? 'admin' : 'member',
    onboardingCompleted: profile?.onboarding_completed ?? null,
  };
  cachedAuth = { result, ts: Date.now() };
  return result;
}

/**
 * Determines the correct destination for an authenticated user.
 * Every user (including admins) enters the user panel directly; admins can open /admin from the menu.
 */
export function resolveDestination(auth: AuthResult): string | null {
  if (auth.state !== 'authenticated') return null;
  if (auth.onboardingCompleted === false) return '/login';
  return '/space';
}

/**
 * Hook for pages that use or require authentication.
 * Returns auth state immediately from short-lived memory cache when valid and revalidates in background.
 * @param requiredRole 'admin' | 'user' | 'optional' | null
 *   - 'admin': requires admin role, redirects non-admins to /space and guests to /login
 *   - 'user' / null: requires authenticated session (admins allowed in user panel), redirects guests to /login
 *   - 'optional': resolves session without redirecting guests (allows direct entry into the user panel)
 */
export function useAuthGuard(requiredRole: 'admin' | 'user' | 'optional' | null = null) {
  const router = useRouter();
  const [auth, setAuth] = useState<AuthResult>(() => {
    const cached = getFreshCachedAuth();
    if (!cached || cached.state !== 'authenticated') return EMPTY_AUTH;
    if (requiredRole === 'admin' && cached.role !== 'admin') return EMPTY_AUTH;
    return cached;
  });

  useEffect(() => {
    let cancelled = false;
    let requestVersion = 0;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    const syncAuth = async () => {
      const version = ++requestVersion;
      let result: AuthResult;
      try {
        result = await resolveAuth();
      } catch {
        if (!cancelled && version === requestVersion) setAuth(EMPTY_AUTH);
        return;
      }
      if (cancelled || version !== requestVersion) return;

      if (result.state === 'mfa_required') {
        setAuth(result);
        router.replace('/login');
        return;
      }

      if (result.state === 'unauthenticated') {
        setAuth(result);
        if (requiredRole !== 'optional') {
          router.replace('/login');
        }
        return;
      }

      if (requiredRole === 'admin' && result.role !== 'admin') {
        router.replace('/space');
        return;
      }

      setAuth(result);
    };

    void syncAuth();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || event === 'MFA_CHALLENGE_VERIFIED') {
        cachedAuth = null;
        // Invalidate previous in-flight requests immediately on a session change.
        ++requestVersion;
        if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
          setAuth(current => session?.user.id === current.userId ? current : EMPTY_AUTH);
        }
        clearTimeout(refreshTimer);
        // Supabase auth events run under its session lock: do not fetch inside the callback.
        refreshTimer = setTimeout(() => { void syncAuth(); }, 0);
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer);
      listener.subscription.unsubscribe();
    };
  }, [router, requiredRole]);

  return auth;
}
