
import {
  IconApertureEye,
  IconChronoRing,
  IconKineticLoop,
  IconOrchestStack,
  IconPulseWave,
  IconQualitySeal,
} from '@/components/studio/studio-icons';
import { useI18n } from '@/lib/i18n/provider';

const icons = [
  IconPulseWave,
  IconOrchestStack,
  IconApertureEye,
  IconKineticLoop,
  IconQualitySeal,
  IconChronoRing,
];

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
            const Icon = icons[index] ?? IconPulseWave;
            return (
              <div key={b.title} className="time-card">
                <div className="time-card-icon"><Icon size={19} strokeWidth={1.35} /></div>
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
