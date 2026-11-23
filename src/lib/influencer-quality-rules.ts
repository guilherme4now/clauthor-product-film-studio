export const INFLUENCER_QUALITY_RULES: Record<number, { maxScenes: number; maxSpokenWords: number }> = {
  4: { maxScenes: 1, maxSpokenWords: 7 },
  6: { maxScenes: 2, maxSpokenWords: 11 },
  8: { maxScenes: 2, maxSpokenWords: 15 },
};

interface QualityPlan {
  roteiro?: {
    cenas?: Array<{ fala?: string; duracaoSegundos?: number }>;
  };
}

export function validateInfluencerPlanTiming(plan: QualityPlan, durationSeconds: number): string[] {
  const rules = INFLUENCER_QUALITY_RULES[durationSeconds];
  if (!rules) return ['Duração de vídeo não suportada.'];
  const scenes = plan.roteiro?.cenas ?? [];
  const problems: string[] = [];
  if (scenes.length < 1 || scenes.length > rules.maxScenes) {
    problems.push(`Use entre 1 e ${rules.maxScenes} cena(s) para ${durationSeconds} segundos.`);
  }
  const spokenWords = scenes
    .flatMap((scene) => (scene.fala ?? '').trim().split(/\s+/).filter(Boolean))
    .length;
  if (spokenWords > rules.maxSpokenWords) {
    problems.push(`A fala tem ${spokenWords} palavras; o máximo para ${durationSeconds}s é ${rules.maxSpokenWords}.`);
  }
  const plannedSeconds = scenes.reduce((total, scene) => total + Number(scene.duracaoSegundos ?? 0), 0);
  if (plannedSeconds !== durationSeconds) {
    problems.push(`As cenas somam ${plannedSeconds}s; elas precisam somar exatamente ${durationSeconds}s.`);
  }
  return problems;
}
