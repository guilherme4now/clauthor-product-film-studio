import { lazy, Suspense } from 'react';
import { PublicAlbumChat } from '@/components/pages/public-album-chat';
import { useSearchParams } from '@/lib/next-compat/navigation';
import { Navbar } from '@/components/landing/navbar';
import {
  GovernanceTrustSection,
  OutcomeHero,
  RealExecutionDemoSection,
  WhatToSolveSection,
} from '@/components/landing/solutions-home-sections';
import { Pricing } from '@/components/landing/pricing';
import { CallToAction } from '@/components/landing/call-to-action';
import { Footer } from '@/components/landing/footer';
import { FAQ } from '@/components/landing/faq';
import { LegalDocument } from '@/components/landing/legal-document';
import { ClayScrollProgress } from '@/components/landing/clay-motion';
import { getMessages } from '@/lib/i18n/messages';
import { useI18n } from '@/lib/i18n/provider';

const LazyAuthPanel = lazy(() =>
  import('@/components/auth/auth-panel').then((m) => ({ default: m.AuthPanel })),
);

export function HomePage() {
  const search = useSearchParams();
  return search.get('pagina') === 'institucional' ? <InstitutionalHomePage /> : <PublicAlbumChat />;
}

function InstitutionalHomePage() {
  return (
    <div className="public-site is-clay">
      <ClayScrollProgress />
      <Navbar />
      <OutcomeHero />
      <WhatToSolveSection />
      <RealExecutionDemoSection />
      <GovernanceTrustSection />
      <FAQ />
      <Pricing />
      <CallToAction />
      <Footer />
    </div>
  );
}

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const { locale } = useI18n();
  const { legal } = getMessages(locale);
  const doc = kind === 'terms' ? legal.terms : legal.privacy;
  return (
    <div className="public-site is-clay">
      <ClayScrollProgress />
      <Navbar />
      <LegalDocument eyebrow={legal.eyebrow} title={doc.title} updated={legal.updated} sections={doc.sections} />
      <Footer />
    </div>
  );
}

export function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#070709]" />}>
      <LazyAuthPanel />
    </Suspense>
  );
}
