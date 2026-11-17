import ptBR from '@/locales/pt-BR.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import ptBRTeams from '@/locales/teams/pt-BR.json';
import enTeams from '@/locales/teams/en.json';
import esTeams from '@/locales/teams/es.json';
import type { TeamCopy } from '@/lib/product-squads-data';
import type { Locale } from './config';

export type Messages = typeof ptBR & { teams: Record<string, TeamCopy> };

const MESSAGES: Record<Locale, Messages> = {
  'pt-BR': { ...ptBR, teams: ptBRTeams },
  en: { ...en, teams: enTeams },
  es: { ...es, teams: esTeams },
};

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale];
}
