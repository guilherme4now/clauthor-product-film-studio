
import { ArrowRight } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { useI18n } from '@/lib/i18n/provider';
import { ClayReveal } from './clay-motion';

export function CallToAction() {
  const { t } = useI18n();
  return (
    <section className="cta-section" id="cta-times">
      <ClayReveal className="cta-inner">
        <h2>{t('cta.title')}</h2>
        <p>{t('cta.text')}</p>
        <Link href="/space" className="btn-primary">{t('cta.button')} <ArrowRight size={16} /></Link>
      </ClayReveal>
    </section>
  );
}
