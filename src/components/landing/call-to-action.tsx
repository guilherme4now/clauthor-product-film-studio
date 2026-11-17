
import { ArrowRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';

export function CallToAction() {
  const { t } = useI18n();
  return (
    <section className="cta-section" id="cta-times">
      <div className="cta-inner">
        <h2>{t('cta.title')}</h2>
        <p>{t('cta.text')}</p>
        <a href="#times-showcase" className="btn-primary">{t('cta.button')} <ArrowRight size={16} /></a>
      </div>
    </section>
  );
}
