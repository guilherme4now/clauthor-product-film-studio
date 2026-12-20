import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { HomePage } from '@/components/pages/public-pages';

const LazySpacePage = lazy(() => import('@/components/pages/space-page'));

function wantsLandingPreview(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('landing') === '1' || params.get('site') === '1';
}

/**
 * Direct entry into the user panel (`SpacePage`) used by `/` and `/app`:
 * - Every visitor (signed in or guest) lands straight inside the user workspace with zero login wall.
 * - `?landing=1` (or `?site=1`) renders the dark public showcase (`HomePage`).
 */
export function DirectAppEntry(_props: { redirectTo?: string } = {}) {
  const [showLanding, setShowLanding] = useState<boolean>(wantsLandingPreview);

  useEffect(() => {
    setShowLanding(wantsLandingPreview());
  }, []);

  if (showLanding) {
    return <HomePage />;
  }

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
