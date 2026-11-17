
import { ArrowUpRight, Check, Circle, LockKeyhole, Zap } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';

export function HeroPreview() {
  const { t } = useI18n();
  const activity = [
    { label: t('heroPreview.activity.briefing'), detail: t('heroPreview.activity.briefingDetail'), status: 'done' },
    { label: t('heroPreview.activity.context'), detail: t('heroPreview.activity.contextDetail'), status: 'active' },
    { label: t('heroPreview.activity.review'), detail: t('heroPreview.activity.reviewDetail'), status: 'next' },
  ];

  return (
    <div className="hero-product-preview" aria-label={t('heroPreview.label')}>
      <div className="hero-product-topbar">
        <div className="hero-product-brand"><span><Zap size={12} fill="currentColor" /></span><strong>clauthor</strong><small>{t('heroPreview.workspace')}</small></div>
        <div className="hero-product-top-actions"><span><i /> {t('heroPreview.connected')}</span><button aria-label={t('heroPreview.openPreview')}><ArrowUpRight size={14} /></button></div>
      </div>
      <div className="hero-product-body">
        <div className="hero-product-heading"><div><small>{t('heroPreview.team')}</small><h2>{t('heroPreview.title')}</h2></div><span className="hero-product-secure"><LockKeyhole size={11} /> {t('heroPreview.private')}</span></div>
        <div className="hero-product-grid">
          <div className="hero-product-chat">
            <div className="hero-product-message hero-product-message-agent"><span className="hero-agent-mark"><Zap size={12} fill="currentColor" /></span><div><strong>{t('heroPreview.coordinator')}</strong><p>{t('heroPreview.agentGreeting')}</p><time>{t('heroPreview.now')}</time></div></div>
            <div className="hero-product-message hero-product-message-user"><div><strong>{t('heroPreview.you')}</strong><p>{t('heroPreview.userMessage')}</p><time>{t('heroPreview.now')}</time></div><span className="hero-user-mark">V</span></div>
            <div className="hero-product-message hero-product-message-agent hero-product-message-latest"><span className="hero-agent-mark"><Zap size={12} fill="currentColor" /></span><div><strong>{t('heroPreview.coordinator')}</strong><p>{t('heroPreview.agentReply')}</p><div className="hero-typing"><i /><i /><i /></div></div></div>
            <div className="hero-product-composer"><span>{t('heroPreview.composer')}</span><button aria-label={t('heroPreview.send')}><ArrowUpRight size={14} /></button></div>
          </div>
          <aside className="hero-product-activity"><div className="hero-activity-heading"><small>{t('heroPreview.activityTitle')}</small><span>{t('heroPreview.live')}</span></div><div className="hero-activity-list">{activity.map((item) => <div className={`hero-activity-item ${item.status}`} key={item.label}><span><Circle size={9} fill="currentColor" /></span><div><strong>{item.label}</strong><small>{item.detail}</small></div><Check size={12} /></div>)}</div><div className="hero-activity-footer"><span>{t('heroPreview.progress')}</span><strong>68%</strong><i><b /></i></div></aside>
        </div>
      </div>
    </div>
  );
}
