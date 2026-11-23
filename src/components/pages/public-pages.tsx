import { Navbar } from '@/components/landing/navbar';
import { Hero } from '@/components/landing/hero';
import { HowItWorks } from '@/components/landing/how-it-works';
import { LiveSimulationSection } from '@/components/landing/live-simulation-section';
import { TimeShowcase } from '@/components/landing/time-showcase';
import { Benefits } from '@/components/landing/benefits';
import { Pricing } from '@/components/landing/pricing';
import { CallToAction } from '@/components/landing/call-to-action';
import { Footer } from '@/components/landing/footer';
import { Testimonials } from '@/components/landing/testimonials';
import { FAQ } from '@/components/landing/faq';
import { WhatsAppAgentCta } from '@/components/landing/whatsapp-agent-cta';
import { LegalDocument } from '@/components/landing/legal-document';
import { AuthPanel } from '@/components/auth/auth-panel';
import { getMessages } from '@/lib/i18n/messages';
import { useI18n } from '@/lib/i18n/provider';

export function HomePage() {
  const { locale } = useI18n();
  const proof = getMessages(locale).proof;
  return (
    <div className="public-site">
      <Navbar />
      <Hero />
      <WhatsAppAgentCta />
      <div className="proof-bar">
        {proof.map((item) => (
          <div key={item.title} className="proof-item">
            <strong>{item.title}</strong>
            <span>{item.text}</span>
          </div>
        ))}
      </div>
      <TimeShowcase />
      <LiveSimulationSection />
      <Testimonials />
      <HowItWorks />
      <Benefits />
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
