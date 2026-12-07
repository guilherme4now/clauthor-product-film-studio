import { describe, expect, it } from 'vitest';

import { buildTeamTemplates, productSquads, type TeamCopy } from '@/lib/product-squads-data';
import enTeams from '@/locales/teams/en.json';
import esTeams from '@/locales/teams/es.json';
import ptBRTeams from '@/locales/teams/pt-BR.json';

describe('Teams catalog integrity across all locales', () => {
  it('populates complete metadata for every team in pt-BR, en, and es', () => {
    const locales: Array<[string, Record<string, TeamCopy>]> = [
      ['pt-BR', ptBRTeams as Record<string, TeamCopy>],
      ['en', enTeams as Record<string, TeamCopy>],
      ['es', esTeams as Record<string, TeamCopy>],
    ];

    for (const [lang, copy] of locales) {
      const built = buildTeamTemplates(copy);
      expect(built.length).toBeGreaterThan(0);
      for (const team of built) {
        expect(team.name, `${lang}:${team.id} missing name`).toBeTruthy();
        expect(team.description, `${lang}:${team.id} missing description`).toBeTruthy();
        expect(Array.isArray(team.examples) && team.examples.length > 0, `${lang}:${team.id} missing examples`).toBe(true);
        expect(
          Array.isArray(team.executionSteps) && team.executionSteps.length > 0,
          `${lang}:${team.id} missing executionSteps`,
        ).toBe(true);
        expect(team.agents.length, `${lang}:${team.id} missing agents`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps squad-war-room-ads on its own Ads workflow instead of ReelsStudio', () => {
    const warRoom = productSquads.find((t) => t.id === 'squad-war-room-ads');
    expect(warRoom).toBeDefined();
    expect(warRoom?.usesReelsStudio).toBeFalsy();
  });
});
