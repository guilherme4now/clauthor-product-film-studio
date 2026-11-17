
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { Locale } from './config';
import type { Messages } from './messages';

type I18nValue = {
  locale: Locale;
  t: (key: string, params?: Record<string, string | number>) => string;
  raw: <T = unknown>(key: string) => T;
};

const I18nContext = createContext<I18nValue | null>(null);

function lookup(source: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    if (node && typeof node === 'object' && part in node) return (node as Record<string, unknown>)[part];
    return undefined;
  }, source);
}

export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: ReactNode }) {
  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      const value = lookup(messages, key);
      if (typeof value !== 'string') return key;
      if (!params) return value;
      return Object.entries(params).reduce((text, [name, replacement]) => text.replaceAll(`{${name}}`, String(replacement)), value);
    },
    [messages],
  );

  const raw = useCallback(<T,>(key: string) => lookup(messages, key) as T, [messages]);

  const value = useMemo(() => ({ locale, t, raw }), [locale, t, raw]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}
