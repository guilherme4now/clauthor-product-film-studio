
import Image from '@/lib/next-compat/image';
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
    { label: t('nav.times'), href: `${home}#times` },
    { label: t('nav.howItWorks'), href: `${home}#como-funciona` },
    { label: t('nav.plans'), href: `${home}#planos` },
    { label: 'Estúdio', href: '/estudio' },
  ];

  return (
    <header className="nav">
      <div className="nav-inner">
        <a href={home} className="nav-brand" aria-label="clauthor">
          <Image src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="clauthor" width={96} height={32} priority />
        </a>
        <nav className="nav-links">
          {links.map((l) => (<a key={l.href} href={l.href}>{l.label}</a>))}
        </nav>
        <div className="nav-actions">
          <LanguageSwitcher />
          <a href={loginHref} className="nav-cta">{t('nav.login')}</a>
        </div>
        <button className="nav-burger" onClick={() => setOpen(!open)} aria-label={t('nav.menu')} aria-expanded={open}>
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <div className="nav-mobile">
          {links.map((l) => (<a key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</a>))}
          <a href={loginHref} onClick={() => setOpen(false)}>{t('nav.login')}</a>
          <LanguageSwitcher variant="inline" />
        </div>
      )}
    </header>
  );
}
