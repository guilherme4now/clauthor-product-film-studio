
import { ChevronDown, HelpCircle } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';
import { ClayReveal } from './clay-motion';

interface FAQItem {
  question: string;
  answer: string;
}

export function FAQ() {
  const { t, raw } = useI18n();
  const items = raw<FAQItem[]>('faq.items');

  return (
    <section className="faq-section" id="faq" aria-labelledby="faq-title">
      <div className="section-inner faq-inner">
        <ClayReveal className="faq-heading">
          <p className="section-eyebrow"><HelpCircle size={13} /> {t('faq.eyebrow')}</p>
          <h2 className="section-title" id="faq-title">{t('faq.title')}</h2>
          <p className="section-sub">{t('faq.sub')}</p>
        </ClayReveal>
        <ClayReveal delay={0.08} className="faq-list">
          {items.map((item, index) => (
            <details className="faq-item" key={item.question} open={index === 0}>
              <summary>
                <span>{item.question}</span>
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </ClayReveal>
      </div>
    </section>
  );
}
