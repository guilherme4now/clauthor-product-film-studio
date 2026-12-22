import { lazy, Suspense } from 'react';
import { Navbar } from '@/components/landing/navbar';
import { LaunchHome } from '@/components/landing/launch-home';
import { Pricing } from '@/components/landing/pricing';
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
      <main>
        <LaunchHome />
        <Pricing />
        <FAQ />
      </main>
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
