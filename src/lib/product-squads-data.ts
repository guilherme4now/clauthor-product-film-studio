import type { LucideIcon } from 'lucide-react';
import {
  FileText,
  Film,
  Flame,
  Megaphone,
  MessageCircle,
  Radar,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Video,
  Clapperboard,
  Zap,
} from 'lucide-react';
import ptBRTeams from '@/locales/teams/pt-BR.json';

export interface TeamAgent {
  name: string;
  role: string;
}

export interface TeamTemplate {
  id: string;
  name: string;
  description: string;
  accent: string;
  icon: LucideIcon;
  agents: TeamAgent[];
  briefingExample: string;
  howItWorks: string;
  examples: string[];
  executionSteps: string[];
  formatLabel?: string;
  formatOptions?: string[];
  attachmentLabel?: string;
  isCustom?: boolean;
  comingSoon?: boolean;
  quickPrompts?: string[];
  chatPlaceholder?: string;
  welcomeMessage?: string;
  price?: number;
  tokenBudget?: number;
  usesWizard?: boolean;
  usesReelsStudio?: boolean;
  landingPath?: string;
}

export type TeamCopy = Pick<
  TeamTemplate,
  'name' | 'description' | 'agents' | 'briefingExample' | 'howItWorks' | 'examples' | 'executionSteps'
> &
  Partial<
    Pick<TeamTemplate, 'formatLabel' | 'formatOptions' | 'attachmentLabel' | 'quickPrompts' | 'chatPlaceholder' | 'welcomeMessage'>
  >;

type TeamVisual = {
  id: string;
  accent: string;
  icon: LucideIcon;
  price?: number;
  tokenBudget?: number;
  usesWizard?: boolean;
  usesReelsStudio?: boolean;
  landingPath?: string;
  comingSoon?: boolean;
};

// Only the teams whose agents are registered and verified end to end are selectable.
// The rest stay in the catalogue, labelled "Em breve", until their agents are configured.
const TEAM_VISUALS: TeamVisual[] = [
  { id: 'squad-videos', accent: '#e53e3e', icon: Video, price: 120, tokenBudget: 10_000_000, comingSoon: true },
  { id: 'squad-conteudo', accent: '#dc2626', icon: FileText, price: 97, tokenBudget: 8_000_000, comingSoon: true },
  { id: 'squad-marketing', accent: '#ef4444', icon: Megaphone, price: 187, tokenBudget: 12_000_000, comingSoon: true },
  { id: 'squad-juridico', accent: '#dc2626', icon: Scale, price: 247, tokenBudget: 15_000_000 },
  { id: 'squad-reputacao', accent: '#e53e3e', icon: ShieldCheck, price: 147, tokenBudget: 8_000_000, comingSoon: true },
  { id: 'squad-social-seller', accent: '#e11d48', icon: MessageCircle, price: 127, tokenBudget: 8_000_000, comingSoon: true },
  { id: 'squad-reacende', accent: '#f43f5e', icon: RefreshCw, price: 127, tokenBudget: 8_000_000, comingSoon: true },
  { id: 'squad-videos-virais', accent: '#ff4757', icon: TrendingUp, price: 167, tokenBudget: 12_000_000, comingSoon: true },
  { id: 'squad-copywriting', accent: '#c81e1e', icon: FileText, price: 107, tokenBudget: 8_000_000, comingSoon: true },
  { id: 'squad-redes-sociais', accent: '#e11d48', icon: Megaphone, price: 137, tokenBudget: 10_000_000, comingSoon: true },
  { id: 'squad-influencer-ia', accent: '#ea580c', icon: Clapperboard, price: 49, tokenBudget: 4_000_000, usesWizard: true, landingPath: '/time-de-influencer-ia' },
  { id: 'squad-reels-ia', accent: '#e53950', icon: Clapperboard, price: 147, tokenBudget: 10_000_000, usesReelsStudio: true },
  { id: 'squad-war-room-ads', accent: '#f97316', icon: Flame, price: 197, tokenBudget: 14_000_000, usesReelsStudio: true },
  { id: 'squad-podcast-clips', accent: '#8b5cf6', icon: Video, price: 137, tokenBudget: 10_000_000, comingSoon: true },
  { id: 'squad-launch-architect', accent: '#f43f5e', icon: TrendingUp, price: 227, tokenBudget: 14_000_000, comingSoon: true },
  { id: 'squad-brand-guardian', accent: '#3b82f6', icon: ShieldCheck, price: 167, tokenBudget: 10_000_000, comingSoon: true },
  { id: 'squad-seasonal-studio', accent: '#e11d48', icon: Sparkles, price: 97, tokenBudget: 8_000_000 },
  { id: 'squad-product-film', accent: '#eab308', icon: Film, price: 247, tokenBudget: 16_000_000, comingSoon: true },
  { id: 'squad-clone-ugc', accent: '#ec4899', icon: Sparkles, price: 179, tokenBudget: 12_000_000, comingSoon: true },
  { id: 'squad-trend-remixer', accent: '#06b6d4', icon: Radar, price: 147, tokenBudget: 10_000_000, comingSoon: true },
  { id: 'squad-whatsapp-video', accent: '#10b981', icon: Zap, price: 167, tokenBudget: 12_000_000, comingSoon: true },
  { id: 'squad-spy-concorrentes', accent: '#f97316', icon: Radar, price: 187, tokenBudget: 12_000_000 },
  { id: 'squad-carrossel-viral', accent: '#ec4899', icon: Sparkles, price: 127, tokenBudget: 8_000_000 },
  { id: 'squad-oferta-irresistivel', accent: '#eab308', icon: TrendingUp, price: 197, tokenBudget: 14_000_000 },
  { id: 'squad-closer-dm', accent: '#10b981', icon: MessageCircle, price: 147, tokenBudget: 10_000_000 },
  { id: 'squad-hooks-3s', accent: '#e11d48', icon: Flame, price: 117, tokenBudget: 8_000_000 },
  { id: 'squad-atendimento-vip', accent: '#06b6d4', icon: MessageCircle, price: 167, tokenBudget: 12_000_000 },
  { id: 'squad-seo-organico', accent: '#3b82f6', icon: TrendingUp, price: 147, tokenBudget: 10_000_000 },
  { id: 'squad-cfo-lucro', accent: '#eab308', icon: ShieldCheck, price: 217, tokenBudget: 14_000_000 },
];

export type ExecutiveRoleKey = 'CEO' | 'CMO' | 'CDO' | 'CFO' | 'CTO' | 'CIO';

export const EXECUTIVE_ROLES: Record<ExecutiveRoleKey, TeamAgent> = {
  CEO: { name: 'Clauthor (CEO)', role: 'CEO · Direção Estratégica & Visão Suprema' },
  CMO: { name: 'CMO', role: 'Chief Marketing Officer · Oferta, Tráfego & Conversão' },
  CDO: { name: 'CDO', role: 'Chief Design Officer · Estética, Vídeo & Direção Criativa' },
  CFO: { name: 'CFO', role: 'Chief Financial Officer · ROI, Margem & Lucro' },
  CTO: { name: 'CTO', role: 'Chief Technology Officer · Automação, IA & Escala Técnica' },
  CIO: { name: 'CIO', role: 'Chief Information Officer · Dados, Segurança, Compliance & Inteligência' },
};

export const EXECUTIVE_BOARD: TeamAgent[] = Object.values(EXECUTIVE_ROLES);

const SQUAD_EXECUTIVE_LEAD: Record<string, Exclude<ExecutiveRoleKey, 'CEO'>> = {
  // CDO · Criação, Vídeo, Design & Marca
  'squad-videos': 'CDO',
  'squad-videos-virais': 'CDO',
  'squad-influencer-ia': 'CDO',
  'squad-reels-ia': 'CDO',
  'squad-podcast-clips': 'CDO',
  'squad-brand-guardian': 'CDO',
  'squad-seasonal-studio': 'CDO',
  'squad-product-film': 'CDO',
  'squad-carrossel-viral': 'CDO',
  'squad-hooks-3s': 'CDO',

  // CMO · Marketing, Ads, Conteúdo & Vendas
  'squad-conteudo': 'CMO',
  'squad-marketing': 'CMO',
  'squad-social-seller': 'CMO',
  'squad-reacende': 'CMO',
  'squad-copywriting': 'CMO',
  'squad-redes-sociais': 'CMO',
  'squad-war-room-ads': 'CMO',
  'squad-launch-architect': 'CMO',
  'squad-oferta-irresistivel': 'CMO',
  'squad-closer-dm': 'CMO',

  // CFO · Financeiro, Margem & Lucro
  'squad-cfo-lucro': 'CFO',

  // CTO · Tecnologia, Automação & Engenharia
  'squad-clone-ugc': 'CTO',
  'squad-whatsapp-video': 'CTO',
  'squad-seo-organico': 'CTO',

  // CIO · Dados, Inteligência, Segurança & Compliance
  'squad-juridico': 'CIO',
  'squad-reputacao': 'CIO',
  'squad-trend-remixer': 'CIO',
  'squad-spy-concorrentes': 'CIO',
  'squad-atendimento-vip': 'CIO',
};

export function getExecutivesForSquad(squadId: string): TeamAgent[] {
  const leadKey = SQUAD_EXECUTIVE_LEAD[squadId];
  return leadKey ? [EXECUTIVE_ROLES.CEO, EXECUTIVE_ROLES[leadKey]] : [EXECUTIVE_ROLES.CEO];
}

function mergeWithExecutiveBoard(squadId: string, specialists: TeamAgent[] = []): TeamAgent[] {
  const existingNames = new Set(specialists.map((a) => a.name.toLowerCase()));
  const board = getExecutivesForSquad(squadId).filter((exec) => !existingNames.has(exec.name.toLowerCase()));
  return [...board, ...specialists];
}

export function buildTeamTemplates(copy: Record<string, TeamCopy>): TeamTemplate[] {
  return TEAM_VISUALS.map((visual) => {
    const teamCopy = copy[visual.id];
    return {
      ...visual,
      ...teamCopy,
      agents: mergeWithExecutiveBoard(visual.id, teamCopy?.agents),
    };
  });
}

export const productSquads: TeamTemplate[] = buildTeamTemplates(ptBRTeams);
