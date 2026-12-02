import { describe, expect, it } from 'vitest';
import {
  CHAT_TEAM_AD_ID,
  CORE_CHAT_TEAMS,
  detectAdvertisingIntent,
  searchChatTeams,
} from '@/lib/chat/chat-teams';
import {
  buildWorkspaceCapabilities,
  isDemoTesterEmail,
} from '@/lib/auth/tester-access.server';

describe('Chat Teams — Time Publicitário, Busca e Descoberta', () => {
  it('detects all required advertising and video prompts automatically', () => {
    const prompts = [
      'Crie um vídeo publicitário para este produto.',
      'Faça um anúncio cinematográfico para minha marca.',
      'Crie um Reels de 10 segundos.',
      'Analise este produto e crie uma campanha.',
      'Quero um vídeo com um influenciador de IA.',
      'Crie uma propaganda para lançamento.',
    ];
    for (const p of prompts) {
      expect(detectAdvertisingIntent(p)).toBe(true);
    }
    expect(detectAdvertisingIntent('Qual foi meu faturamento de março?')).toBe(false);
  });

  it('searches teams by specialty, keyword, category, and discovery filter', () => {
    const adResults = searchChatTeams(CORE_CHAT_TEAMS, 'publicidade');
    expect(adResults[0]?.id).toBe(CHAT_TEAM_AD_ID);

    const salesResults = searchChatTeams(CORE_CHAT_TEAMS, 'vendas');
    expect(salesResults.some((t) => t.name === 'Time de Vendas')).toBe(true);

    const copyResults = searchChatTeams(CORE_CHAT_TEAMS, 'copywriting');
    expect(copyResults.length).toBeGreaterThan(0);

    const trending = searchChatTeams(CORE_CHAT_TEAMS, '', 'em_alta');
    expect(trending.some((t) => t.id === CHAT_TEAM_AD_ID)).toBe(true);

    const recommended = searchChatTeams(CORE_CHAT_TEAMS, '', 'recomendados');
    expect(recommended.length).toBeGreaterThanOrEqual(5);
  });
});

describe('Demo Tester Access (demo@clauthor.com) — Backend Capabilities & Isolation', () => {
  it('identifies demo@clauthor.com case-insensitively and rejects regular emails', () => {
    expect(isDemoTesterEmail('demo@clauthor.com')).toBe(true);
    expect(isDemoTesterEmail(' DEMO@CLAUTHOR.COM ')).toBe(true);
    expect(isDemoTesterEmail('cliente@empresa.com')).toBe(false);
    expect(isDemoTesterEmail(null)).toBe(false);
  });

  it('grants full test capabilities to demo@clauthor.com while enforcing owner_only isolation and non-admin role', () => {
    const demoCaps = buildWorkspaceCapabilities({ email: 'demo@clauthor.com', isAdmin: false });
    expect(demoCaps.role).toBe('demo_tester');
    expect(demoCaps.isAdmin).toBe(false);
    expect(demoCaps.isDemoTester).toBe(true);
    expect(demoCaps.canAccessChat).toBe(true);
    expect(demoCaps.canAccessAllTeams).toBe(true);
    expect(demoCaps.canUseAdTeam).toBe(true);
    expect(demoCaps.canAccessLibrary).toBe(true);
    expect(demoCaps.canTestDevelopmentFeatures).toBe(true);
    expect(demoCaps.dataIsolation).toBe('owner_only');

    const memberCaps = buildWorkspaceCapabilities({ email: 'usuario@empresa.com', isAdmin: false });
    expect(memberCaps.role).toBe('member');
    expect(memberCaps.canAccessAllTeams).toBe(false);
    expect(memberCaps.canTestDevelopmentFeatures).toBe(false);
    expect(memberCaps.dataIsolation).toBe('owner_only');
  });
});
