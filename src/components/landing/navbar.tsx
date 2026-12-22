import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { useModuleVisibility } from '@/lib/space/use-module-visibility';
import { LanguageSwitcher } from './language-switcher';

export function Navbar() {
  const { locale, t } = useI18n();
  const { flags } = useModuleVisibility();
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

  const links = [
    { label: navCopy.studio, href: studioHref, isRoute: true, highlight: true },
    { label: locale === 'en' ? 'AI Influencer' : 'Influencer IA', href: '/time-de-influencer-ia', isRoute: true, highlight: false },
    { label: navCopy.proposals, href: '/propostas', isRoute: true, highlight: false },
    { label: navCopy.plans, href: `${home}#planos`, isRoute: false, highlight: false },
  ].filter((item) => (item.href !== studioHref || flags.studio) && (item.href !== '/propostas' || flags.propostas));

  return (
    <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="nav-inner">
        <Link href={home} className="nav-brand" aria-label="clauthor">
          <Image src="/Clauthor_Logo_with_Red_Dot.png" alt="clauthor" width={96} height={32} priority />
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
        <button className="nav-burger min-h-11 min-w-11" onClick={() => setOpen(!open)} aria-label={t('nav.menu')} aria-expanded={open} aria-controls="public-mobile-navigation">
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <div className="nav-mobile" id="public-mobile-navigation">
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
