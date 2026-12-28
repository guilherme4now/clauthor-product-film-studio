import { describe, expect, it } from 'vitest';
import { buildDefaultSwapPrompt } from '@/lib/studio/albums-catalog';
import { buildAlbumVisualContext } from '@/lib/studio/album-visual-context';
import { buildAlbumScenePrompt } from '@/lib/studio/album-image';
import { buildEditorialVisualPrompt } from '@/lib/studio/carousel-ai';
import { buildInfluencerPhotorealisticImagePrompt } from '@/lib/influencer-photorealism-prompt';
import {
  GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE,
  MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE,
  MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE,
} from '@/lib/studio/biometric-fidelity-rule';

const REQUIRED_TRAITS = [
  /face|rosto/i,
  /eyebrow|sobrancelha/i,
  /eyelash|c[ií]lio/i,
  /nose|nariz/i,
  /mouth|boca/i,
  /smile|sorriso/i,
  /hair|cabelo/i,
  /weight|peso/i,
  /height|altura/i,
  /body|corpo/i,
  /hands|m[aã]os/i,
  /color temperature|lighting|luz/i,
];

describe('Regra global de fidelidade biométrica (13 pontos) + harmonização de luz 8K', () => {
  it('inclui todos os traços anatômicos e harmonização de luz no módulo central', () => {
    for (const pattern of REQUIRED_TRAITS) {
      expect(GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE).toMatch(pattern);
    }
    expect(MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE).toMatch(/EXACTLY 1 head/i);
    expect(MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE).toMatch(/NEVER generate two heads/i);
    expect(MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE).toMatch(/ZERO AI beautification/i);
    expect(MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE).toMatch(/ZERO slimming/i);
    expect(MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE).toMatch(/8K/i);
  });

  it('aplica a regra em todos os álbuns futuros criados no Admin (mulher, homem, bebê, família)', () => {
    for (const subjectType of ['mulher', 'homem', 'bebe', 'familia'] as const) {
      const prompt = buildDefaultSwapPrompt({
        title: 'Novo Ensaio Customizado',
        subjectType,
        theme: 'Ano Novo',
      });
      expect(prompt).toMatch(/nose/i);
      expect(prompt).toMatch(/eyebrow/i);
      expect(prompt).toMatch(/eyelash/i);
      expect(prompt).toMatch(/mouth/i);
      expect(prompt).toMatch(/hands/i);
      expect(prompt).toMatch(/weight/i);
      expect(prompt).toMatch(/8K/i);
    }
  });

  it('aplica a regra global no gerador de cenas de álbum, carrossel com referência e Influencer IA', () => {
    const albumPrompt = buildAlbumScenePrompt({
      productImage: 'data:image/jpeg;base64,AAAA',
      sceneIndex: 0,
      sceneCount: 15,
      theme: 'Editorial',
      visualContext: buildAlbumVisualContext({ category: 'mulher', theme: 'Editorial' }),
    });
    const carouselPrompt = buildEditorialVisualPrompt({
      prompt: 'Retrato editorial minimalista',
      referenceImage: 'data:image/jpeg;base64,AAAA',
    });
    const influencerPrompt = buildInfluencerPhotorealisticImagePrompt({
      hasReferenceImage: true,
      scene: 'Estúdio de luz natural',
    });

    for (const p of [albumPrompt, carouselPrompt, influencerPrompt]) {
      expect(p).toContain(MASTER_HUMAN_BIOMETRIC_FIDELITY_RULE);
      expect(p).toContain(MASTER_8K_SCENE_LIGHT_HARMONIZATION_RULE);
    }
  });
});
