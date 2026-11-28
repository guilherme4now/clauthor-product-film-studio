import { describe, expect, it } from 'vitest';
import { buildTeamTemplates, productSquads, type TeamCopy } from '@/lib/product-squads-data';
import enTeams from '@/locales/teams/en.json';
import esTeams from '@/locales/teams/es.json';

const AVAILABLE_TEAM_IDS = [
  'squad-marketing',
  'squad-juridico',
  'squad-influencer-ia',
  'squad-reels-ia',
  'squad-war-room-ads',
  'squad-seasonal-studio',
  'squad-spy-concorrentes',
  'squad-carrossel-viral',
  'squad-oferta-irresistivel',
  'squad-closer-dm',
  'squad-hooks-3s',
  'squad-atendimento-vip',
  'squad-seo-organico',
  'squad-cfo-lucro',
];

function availableIds(teams: { id: string; comingSoon?: boolean }[]) {
  return teams.filter((team) => !team.comingSoon).map((team) => team.id).sort();
}

describe('team availability', () => {
  it('keeps the active squads selectable', () => {
    expect(availableIds(productSquads)).toEqual([...AVAILABLE_TEAM_IDS].sort());
  });

  it('marks teams without configured agents as coming soon', () => {
    const soon = productSquads.filter((team) => team.comingSoon).map((team) => team.id);
    expect(soon).toHaveLength(15);
    expect(soon).toContain('squad-conteudo');
    expect(soon).not.toContain('squad-marketing');
    expect(soon).not.toContain('squad-reels-ia');
    expect(soon).not.toContain('squad-influencer-ia');
  });

  it('carries the same availability through the other languages', () => {
    for (const copy of [enTeams, esTeams] as Record<string, TeamCopy>[]) {
      const teams = buildTeamTemplates(copy);
      expect(teams).toHaveLength(productSquads.length);
      expect(availableIds(teams)).toEqual([...AVAILABLE_TEAM_IDS].sort());
    }
  });
});
