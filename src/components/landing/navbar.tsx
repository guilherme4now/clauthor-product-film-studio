
import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { LanguageSwitcher } from './language-switcher';

export function Navbar() {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const home = localizedPath(locale, '/');
  const loginHref = localizedPath(locale, '/login');

  const links = [
    { label: t('nav.times'), href: `${home}#times`, isRoute: false },
    { label: t('nav.howItWorks'), href: `${home}#como-funciona`, isRoute: false },
    { label: t('nav.plans'), href: `${home}#planos`, isRoute: false },
    { label: 'Estúdio', href: '/estudio', isRoute: true },
  ];

  return (
    <header className="nav">
      <div className="nav-inner">
        <Link href={home} className="nav-brand" aria-label="clauthor">
          <Image src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="clauthor" width={96} height={32} priority />
        </Link>
        <nav className="nav-links">
          {links.map((l) =>
            l.isRoute ? (
              <Link key={l.href} href={l.href}>{l.label}</Link>
            ) : (
              <a key={l.href} href={l.href}>{l.label}</a>
            ),
          )}
        </nav>
        <div className="nav-actions">
          <LanguageSwitcher />
          <Link href={loginHref} className="nav-cta">{t('nav.login')}</Link>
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
