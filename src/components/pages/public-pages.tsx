import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import { lazy, Suspense } from 'react';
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
  return (
    <div className="public-site is-clay">
      <ClayScrollProgress />
      <Navbar />
      {ALBUM_LAUNCH_ONLY && <section className="mx-auto max-w-5xl px-5 pt-28 pb-8 text-center"><h1 className="text-4xl font-semibold tracking-tight">Seu álbum de estúdio está disponível</h1><p className="mt-4">Natal, Pet, Bebê, Casal, Produtos e outros álbuns publicados. Experimente a primeira prévia grátis.</p><a href="/estudio?colecao=todos#galeria" className="mt-6 inline-flex rounded-full bg-black px-6 py-3 font-semibold text-white">Escolher álbum</a><p className="mt-5 text-sm">Branding, CRM, Influencer IA, Reels e planos: em breve.</p></section>}
      {!ALBUM_LAUNCH_ONLY && <OutcomeHero />}
      {!ALBUM_LAUNCH_ONLY && <WhatToSolveSection />}
      {!ALBUM_LAUNCH_ONLY && <RealExecutionDemoSection />}
      <GovernanceTrustSection />
      <FAQ />
      <Pricing />
      {!ALBUM_LAUNCH_ONLY && <CallToAction />}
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
