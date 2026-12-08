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
import { AuthPanel } from '@/components/auth/auth-panel';
import { getMessages } from '@/lib/i18n/messages';
import { useI18n } from '@/lib/i18n/provider';

export function HomePage() {
  return (
    <div className="public-site is-clay">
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
    <div className="public-site">
      <Navbar />
      <LegalDocument eyebrow={legal.eyebrow} title={doc.title} updated={legal.updated} sections={doc.sections} />
      <Footer />
    </div>
  );
}

export function LoginPage() {
  return <AuthPanel />;
}
