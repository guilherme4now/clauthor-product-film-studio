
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

/**
 * Loads session + profile and returns the auth state.
 * Does NOT redirect — callers decide what to do with the result.
 */
export async function resolveAuth(): Promise<AuthResult> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    return { state: 'unauthenticated', userId: null, role: null, onboardingCompleted: null };
  }
  const userId = sessionData.session.user.id;
  const { data: profile } = await supabase
    .from('company_profiles')
    .select('role, onboarding_completed')
    .eq('id', userId)
    .maybeSingle();

  return {
    state: 'authenticated',
    userId,
    role: (profile?.role as UserRole) ?? 'member',
    onboardingCompleted: profile?.onboarding_completed ?? null,
  };
}

/**
 * Determines the correct destination for an authenticated user.
 * Centralizes the routing logic so every entry point uses the same rules.
 */
export function resolveDestination(auth: AuthResult): string | null {
  if (auth.state !== 'authenticated') return null;
  if (auth.role === 'admin') return '/admin';
  if (auth.onboardingCompleted === false) return '/login';
  return '/space';
}

/**
 * Hook for pages that require authentication.
 * Returns auth state and redirects if needed.
 * @param requiredRole 'admin' | 'user' | null (null = any authenticated user)
 */
export function useAuthGuard(requiredRole: 'admin' | 'user' | null = null) {
  const router = useRouter();
  const [auth, setAuth] = useState<AuthResult>(EMPTY_AUTH);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await resolveAuth();
      if (cancelled) return;

      if (result.state === 'unauthenticated') {
        router.replace('/login');
        return;
      }

      if (requiredRole === 'admin' && result.role !== 'admin') {
        router.replace('/space');
        return;
      }

      if (requiredRole === 'user' && result.role === 'admin') {
        router.replace('/admin');
        return;
      }

      setAuth(result);
    })();
    return () => { cancelled = true; };
  }, [router, requiredRole]);

  return auth;
}
