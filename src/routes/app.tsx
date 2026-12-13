import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthPanel } from '@/components/auth/auth-panel';
import SpacePage from '@/components/pages/space-page';
import { supabase } from '@/lib/supabase';
import { buildSimpleHead } from '@/lib/i18n/seo';

/**
 * Direct Manus/ChatGPT-style entry route (`/app`):
 * - Signed in → opens the main ClauThor chat workspace immediately.
 * - Signed out → renders the ultra-minimalist quick login right at `/app` and enters the chat in 1 click.
 */
function DirectAppEntry() {
  const [status, setStatus] = useState<'checking' | 'signed_in' | 'signed_out'>('checking');

  useEffect(() => {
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
  }, []);

  if (status === 'checking') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#09090b] text-xs text-white/60">
        <Loader2 size={16} className="mr-2 animate-spin" /> Abrindo ClauThor…
      </div>
    );
  }

  if (status === 'signed_in') {
    return <SpacePage />;
  }

  return <AuthPanel redirectTo="/app" onAuthenticated={() => setStatus('signed_in')} />;
}

export const Route = createFileRoute('/app')({
  ssr: false,
  head: () => ({
    ...buildSimpleHead('ClauThor App | Chat & Brand Launch', 'Entre direto no chat do ClauThor para criar sua marca, álbuns e projetos em 1 clique.'),
    meta: [
      ...buildSimpleHead('ClauThor App | Chat & Brand Launch', 'Entre direto no chat do ClauThor para criar sua marca, álbuns e projetos em 1 clique.').meta,
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: DirectAppEntry,
});
