
import { ShieldCheck, Zap, Eye, RefreshCw, Clock, Users } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';

const icons = [Zap, Users, Eye, RefreshCw, ShieldCheck, Clock];

export function Benefits() {
  const { t, raw } = useI18n();
  const items = raw<{ title: string; desc: string }[]>('benefits.items');
  return (
    <section className="section">
      <div className="section-inner">
        <p className="section-eyebrow">{t('benefits.eyebrow')}</p>
        <h2 className="section-title">{t('benefits.title')}</h2>
        <div className="times-grid" style={{ marginTop: '48px' }}>
          {items.map((b, index) => {
            const Icon = icons[index];
            return (
              <div key={b.title} className="time-card">
                <div className="time-card-icon"><Icon size={20} /></div>
                <h3>{b.title}</h3>
                <p>{b.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
