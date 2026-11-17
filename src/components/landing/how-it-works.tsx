
import { FileSearch, Users, ShieldCheck, Zap } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';

const stepIcons = [FileSearch, Users, Zap, ShieldCheck];
const stepNumbers = ['01', '02', '03', '04'];

export function HowItWorks() {
  const { t, raw } = useI18n();
  const steps = raw<{ title: string; desc: string }[]>('how.steps');
  return (
    <section className="section" id="como-funciona">
      <div className="section-inner">
        <p className="section-eyebrow">{t('how.eyebrow')}</p>
        <h2 className="section-title">{t('how.title')}</h2>
        <p className="section-sub">{t('how.sub')}</p>
        <div className="steps">
          {steps.map((step, index) => {
            const Icon = stepIcons[index];
            return (
              <div key={stepNumbers[index]} className="step">
                <div className="step-num">{stepNumbers[index]}</div>
                <Icon size={22} className="step-icon" />
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
