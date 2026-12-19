
import { useEffect, useState } from 'react';
import { useRouter } from '@/lib/next-compat/navigation';
import { supabase } from '@/lib/supabase';

export type UserRole = 'member' | 'admin' | null;
export type AuthState = 'loading' | 'unauthenticated' | 'authenticated';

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
    if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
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
  const userId = sessionData.session.user.id;
  const { data: profile } = await supabase
    .from('company_profiles')
    .select('role, onboarding_completed')
    .eq('id', userId)
    .maybeSingle();

  const result: AuthResult = {
    state: 'authenticated',
    userId,
    role: (profile?.role as UserRole) ?? 'member',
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

    const syncAuth = async () => {
      const result = await resolveAuth();
      if (cancelled) return;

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

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (cancelled) return;
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        cachedAuth = null;
        void syncAuth();
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [router, requiredRole]);

  return auth;
}
