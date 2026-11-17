
import { ArrowUpRight, Quote, Sparkles } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useI18n } from '@/lib/i18n/provider';

const accents = ['#ff3158', '#00e5ff', '#ffb800'];

export function Testimonials() {
  const { t, raw } = useI18n();
  const items = raw<{ quote: string; name: string; role: string }[]>('testimonials.items');
  return (
    <section className="testimonials-section" aria-labelledby="testimonials-title">
      <div className="section-inner">
        <div className="testimonials-heading">
          <div>
            <p className="section-eyebrow"><Sparkles size={13} /> {t('testimonials.eyebrow')}</p>
            <h2 className="section-title" id="testimonials-title">{t('testimonials.titleLine1')}<br />{t('testimonials.titleLine2')}</h2>
          </div>
          <p className="section-sub">{t('testimonials.sub')}</p>
        </div>
        <div className="testimonials-grid">
          {items.map((testimonial, index) => (
            <article className="testimonial-card" key={testimonial.name} style={{ '--testimonial-accent': accents[index] } as CSSProperties}>
              <div className="testimonial-mark"><Quote size={18} /></div>
              <p>“{testimonial.quote}”</p>
              <footer><span className="testimonial-avatar" aria-hidden="true">{testimonial.name.split(/\s+/).map((part) => part.charAt(0)).slice(0, 2).join('')}</span><span><strong>{testimonial.name}</strong><small>{testimonial.role}</small></span><ArrowUpRight size={16} className="testimonial-arrow" /></footer>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
