import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { LanguageSwitcher } from './language-switcher';

export function Navbar() {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const home = localizedPath(locale, '/');
  const loginHref = localizedPath(locale, '/login');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const studioHref = localizedPath(locale, '/estudio');
  const navCopy =
    locale === 'en'
      ? { studio: 'Studio', proposals: 'Proposals', solutions: 'Solutions', plans: 'Pricing' }
      : locale === 'es'
        ? { studio: 'Estudio', proposals: 'Propuestas', solutions: 'Soluciones', plans: 'Planes' }
        : { studio: 'Estúdio', proposals: 'Propostas', solutions: 'Soluções', plans: 'Planos' };

  const soon = locale === 'en' ? 'Coming soon' : locale === 'es' ? 'Próximamente' : 'Em breve';
  const links = [
    { label: navCopy.studio, href: studioHref, isRoute: true, highlight: true },
    { label: ALBUM_LAUNCH_ONLY ? `${navCopy.proposals} · ${soon}` : navCopy.proposals, href: '/propostas', isRoute: true, highlight: false },
    { label: ALBUM_LAUNCH_ONLY ? `${navCopy.solutions} · ${soon}` : navCopy.solutions, href: '/solucoes', isRoute: true, highlight: false },
    { label: navCopy.plans, href: `${home}?pagina=institucional#planos`, isRoute: false, highlight: false },
  ];

  return (
    <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="nav-inner">
        <Link href={home} className="nav-brand" aria-label="clauthor">
          <Image src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="clauthor" width={96} height={32} priority />
        </Link>
        <nav className="nav-links" aria-label="Navegação principal">
          {links.map((l) =>
            l.isRoute ? (
              <Link key={l.href} href={l.href} className={l.highlight ? 'nav-link-studio' : undefined}>
                {l.highlight && <span className="nav-live-dot" aria-hidden="true" />}
                {l.label}
              </Link>
            ) : (
              <a key={l.href} href={l.href}>{l.label}</a>
            ),
          )}
        </nav>
        <div className="nav-actions">
          <LanguageSwitcher />
          <Link href={loginHref} className="nav-cta">
            <span>{t('nav.login')}</span>
            <ArrowUpRight size={13} className="nav-cta-arrow" aria-hidden="true" />
          </Link>
        </div>
        <button className="nav-burger" onClick={() => setOpen(!open)} aria-label={t('nav.menu')} aria-expanded={open}>
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <div className="nav-mobile">
          {links.map((l) =>
            l.isRoute ? (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</Link>
            ) : (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</a>
            ),
          )}
          <Link href={loginHref} onClick={() => setOpen(false)}>{t('nav.login')}</Link>
          <LanguageSwitcher variant="inline" />
        </div>
      )}
    </header>
  );
}
