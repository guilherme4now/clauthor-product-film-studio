
import { useEffect, useRef, useState } from 'react';
import { useRouter } from '@/lib/next-compat/navigation';
import { ChevronDown, Globe2 } from 'lucide-react';
import { LOCALES, LOCALE_COOKIE, LOCALE_META, localizedPath, pathWithoutLocale, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';

export function LanguageSwitcher({ variant = 'dropdown' }: { variant?: 'dropdown' | 'inline' }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (target: Locale) => {
    setOpen(false);
    if (target === locale) return;
    document.cookie = `${LOCALE_COOKIE}=${target}; path=/; max-age=31536000; samesite=lax`;
    router.push(localizedPath(target, pathWithoutLocale(window.location.pathname)));
  };

  if (variant === 'inline') {
    return (
      <div className="nav-mobile-langs" role="group" aria-label={t('nav.language')}>
        {LOCALES.map((item) => (
          <button key={item} type="button" className={`lang-option ${item === locale ? 'is-active' : ''}`} aria-pressed={item === locale} onClick={() => choose(item)}>
            <Globe2 size={13} />
            <span>{t(`languages.${item}`)}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="lang-switcher" ref={rootRef}>
      <button type="button" className="lang-btn" onClick={() => setOpen((value) => !value)} aria-label={t('nav.language')} aria-expanded={open} aria-haspopup="listbox">
        <Globe2 size={13} />
        <span className="lang-code">{LOCALE_META[locale].short}</span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div className="lang-dropdown" role="listbox" aria-label={t('nav.language')}>
          {LOCALES.map((item) => (
            <button key={item} type="button" role="option" aria-selected={item === locale} className={`lang-option ${item === locale ? 'is-active' : ''}`} onClick={() => choose(item)}>
              <Globe2 size={13} />
              <span>{t(`languages.${item}`)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
