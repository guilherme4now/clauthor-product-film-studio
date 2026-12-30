import { describe, expect, it } from 'vitest';
import { MODULES, defaultModuleVisibility, moduleVisible, teamModuleVisible, chatModuleVisibility, isOpenBrandChatIntent } from './module-visibility';
describe('workspace module visibility', () => {
  it('preserves all existing modules by default', () => {
    const flags = defaultModuleVisibility(true);
    expect(MODULES.every(({ id }) => moduleVisible(flags, id))).toBe(true);
  });
  it('hides an optional module, but preserves the core chat and history', () => {
    const flags = { ...defaultModuleVisibility(true), influencer: false, propostas: false };
    expect(moduleVisible(flags, 'influencer')).toBe(false);
    expect(moduleVisible(flags, 'propostas')).toBe(false);
    expect(moduleVisible(flags, 'home')).toBe(true);
    expect(moduleVisible(flags, 'history')).toBe(true);
    expect(moduleVisible(flags, 'account')).toBe(true);
    expect(moduleVisible(flags, 'reels')).toBe(true);
    expect(teamModuleVisible(flags, { id: 'squad-influencer-ia', mode: 'influencer' })).toBe(false);
  });
  it('filters both albums and the public ad team from chat', () => {
    const flags = { ...defaultModuleVisibility(true), studio: false, 'ad-video': false };
    expect(moduleVisible(flags, 'studio-pets')).toBe(false);
    expect(moduleVisible(flags, 'studio-natal')).toBe(false);
    expect(teamModuleVisible(flags, { id: 'custom-album', mode: 'studio' })).toBe(false);
    expect(teamModuleVisible(flags, { id: 'time-publicitario', mode: 'ad-team' })).toBe(false);
  });
});

describe('Brand Studio in the chat', () => {
  it('restores Brand without reopening paused standalone modules or mutating administrative/public settings', () => {
    const configured = defaultModuleVisibility(true);
    const chat = chatModuleVisibility(configured);
    expect(moduleVisible(chat, 'brand-launch')).toBe(true);
    expect(moduleVisible(chat, 'site-studio')).toBe(true);
    expect(moduleVisible(chatModuleVisibility({...configured, 'brand-launch':false}), 'site-studio')).toBe(false);
    expect(moduleVisible(chat, 'studio-natal')).toBe(false);
    expect(moduleVisible(chat, 'influencer')).toBe(true);
    expect(moduleVisible(chat, 'ad-video')).toBe(true);
    expect(moduleVisible(chatModuleVisibility({...configured, 'ad-video':false}), 'ad-video')).toBe(false);
    expect(configured.studio).toBe(true);
    expect(moduleVisible(chatModuleVisibility({...configured, influencer:false}), 'influencer')).toBe(false);
    expect(moduleVisible(chat, 'reels')).toBe(false);
    expect(moduleVisible(chat, 'crm-erp')).toBe(false);
    expect(configured.influencer).toBe(true);
    expect(moduleVisible(chatModuleVisibility({...configured, 'brand-launch':false}), 'brand-launch')).toBe(false);
  });
  it('opens the Brand workspace without treating an open command as a new paid naming request', () => {
    for (const text of ['Brand', 'Abrir o Brand Studio', 'quero acessar o branding', 'Criar marca', 'minhas marcas']) {
      expect(isOpenBrandChatIntent(text)).toBe(true);
    }
    for (const text of ['Crie uma marca de roupas', 'Quero criar influencer IA', 'Abrir Natal', 'Crie um logo', 'Quanto custa branding?']) {
      expect(isOpenBrandChatIntent(text)).toBe(false);
    }
  });
});
