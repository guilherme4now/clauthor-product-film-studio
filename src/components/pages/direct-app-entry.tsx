import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthPanel } from '@/components/auth/auth-panel';
import { HomePage } from '@/components/pages/public-pages';
import { supabase } from '@/lib/supabase';

const LazySpacePage = lazy(() => import('@/components/pages/space-page'));

function wantsLandingPreview(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('landing') === '1' || params.get('site') === '1';
}

/**
 * Direct Manus/ChatGPT-style entry used by `/` and `/app`:
 * - `?landing=1` (or `?site=1`) renders the dark public showcase (`HomePage`).
 * - Signed in -> opens the ClauThor chat workspace immediately.
 * - Signed out -> renders the dark quick-entry login right at `/` and enters the chat in 1 click.
 */
export function DirectAppEntry({ redirectTo = '/' }: { redirectTo?: string }) {
  const [status, setStatus] = useState<'checking' | 'signed_in' | 'signed_out'>('checking');
  const [showLanding, setShowLanding] = useState<boolean>(wantsLandingPreview);

  useEffect(() => {
    setShowLanding(wantsLandingPreview());
  }, []);

  useEffect(() => {
    if (showLanding) return;
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setStatus(data.session ? 'signed_in' : 'signed_out');
      })
      .catch(() => {
        if (active) setStatus('signed_out');
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setStatus(session ? 'signed_in' : 'signed_out');
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [showLanding]);

  if (showLanding) {
    return <HomePage />;
  }

  if (status === 'checking') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#07070a] text-xs text-white/60">
        <Loader2 size={16} className="mr-2 animate-spin" /> Abrindo ClauThor…
      </div>
    );
  }

  if (status === 'signed_in') {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[100dvh] items-center justify-center bg-[#07070a] text-xs text-white/60">
            <Loader2 size={16} className="mr-2 animate-spin" /> Carregando espaço…
          </div>
        }
      >
        <LazySpacePage />
      </Suspense>
    );
  }

  return <AuthPanel redirectTo={redirectTo} onAuthenticated={() => setStatus('signed_in')} />;
}
