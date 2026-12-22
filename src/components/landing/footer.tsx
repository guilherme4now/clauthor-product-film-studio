
import { ArrowUpRight, Heart, Instagram, Linkedin, Youtube } from 'lucide-react';
import { localizedPath } from '@/lib/i18n/config';
import { useModuleVisibility } from '@/lib/space/use-module-visibility';
import { useI18n } from '@/lib/i18n/provider';

export function Footer() {
  const { locale, t } = useI18n();
  const { flags } = useModuleVisibility();
  const home = localizedPath(locale, '/');

  return (
    <footer className="footer" id="contato">
      <div className="footer-inner">
        <div className="footer-brand">
          <a className="footer-logo" href={home} aria-label="clauthor">
            <span className="footer-logo-mark">c</span>
            <span>clauthor</span>
          </a>
          <p>{t('footer.description')}</p>
          <div className="footer-social" aria-label={t('footer.socialLabel')}>
            <a href="https://www.linkedin.com/" target="_blank" rel="noreferrer" aria-label="LinkedIn"><Linkedin size={16} /></a>
            <a href="https://www.instagram.com/" target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={16} /></a>
            <a href="https://www.youtube.com/" target="_blank" rel="noreferrer" aria-label="YouTube"><Youtube size={16} /></a>
          </div>
        </div>
        <div className="footer-col">
          <h4>{t('footer.product')}</h4>
          {flags.studio && <a href="/estudio">Estúdio de Fotos <ArrowUpRight size={12} /></a>}
          {flags.propostas && <a href="/propostas">Propostas &amp; Contratos <ArrowUpRight size={12} /></a>}
          <a href="/solucoes">Soluções de IA <ArrowUpRight size={12} /></a>
          <a href="/templates">Catálogo de Templates <ArrowUpRight size={12} /></a>
          <a href={`${home}#planos`}>{t('nav.plans')} <ArrowUpRight size={12} /></a>
        </div>
        <div className="footer-col">
          <h4>{t('footer.resources')}</h4>
          <a href={`${home}#faq`}>{t('footer.faq')} <ArrowUpRight size={12} /></a>
          <a href={localizedPath(locale, '/login')}>{t('footer.contactAction')} <ArrowUpRight size={12} /></a>
          <a href={localizedPath(locale, '/politica-privacidade')}>{t('footer.privacy')} <ArrowUpRight size={12} /></a>
          <a href={localizedPath(locale, '/termos-uso')}>{t('footer.terms')} <ArrowUpRight size={12} /></a>
        </div>
        <div className="footer-contact-card">
          <span className="footer-contact-label">{t('footer.contact')}</span>
          <p>{t('footer.contactText')}</p>
          <a href={localizedPath(locale, '/login')} className="footer-contact-link">{t('footer.contactAction')} <ArrowUpRight size={14} /></a>
        </div>
      </div>
      <div className="footer-bottom">
        <span className="footer-signature">{t('footer.madeWith')} <Heart className="footer-signature-heart" size={12} fill="currentColor" aria-hidden="true" /> · {t('footer.copyright', { year: new Date().getFullYear() })}</span>
        <span>{t('footer.disclaimer')}</span>
      </div>
    </footer>
  );
}
