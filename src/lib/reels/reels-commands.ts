import {
  defaultBanner,
  type ReelsAspectRatio,
  type ReelsBannerConfig,
  type ReelsDesign,
  type ReelsProject,
} from './reels-types';

export type ConversationalCommandResult =
  | { kind: 'undo'; summary: string }
  | { kind: 'redo'; summary: string }
  | { kind: 'search_references'; query: string; summary: string }
  | { kind: 'generate_variations'; count: number; summary: string }
  | {
      kind: 'edit_design';
      designPatch: Partial<ReelsDesign>;
      durationSeconds?: number;
      summary: string;
    };

const NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  três: 3,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
};

function extractNumber(text: string): number | null {
  const digit = text.match(/(\d+)/);
  if (digit) return Number(digit[1]);
  const lower = text.toLowerCase();
  for (const [word, value] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\b`, 'i').test(lower)) return value;
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Interprets natural-language video editing commands sent inside the Reels chat
 * so users can edit banners, aspect ratios, trims, styles, variations, and references
 * conversationally without leaving the thread.
 */
export function parseConversationalEdit(
  rawMessage: string,
  project: ReelsProject | null,
): ConversationalCommandResult | null {
  const text = rawMessage.trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // 1. Undo / Redo
  if (/^(desfazer|voltar|undo|desfaz)\b/i.test(lower)) {
    return { kind: 'undo', summary: 'Última alteração desfeita.' };
  }
  if (/^(refazer|redo|refaz)\b/i.test(lower)) {
    return { kind: 'redo', summary: 'Alteração refeita.' };
  }

  // 2. Reference search or URL analysis
  if (
    /(pesquis|encontr|busqu|procur|refer[eê]ncia|exemplos? de v[ií]deo)/i.test(lower) ||
    /^https?:\/\/\S+/i.test(text)
  ) {
    return {
      kind: 'search_references',
      query: text,
      summary: 'Busquei referências visuais relevantes e organizei os resultados no chat.',
    };
  }

  // 3. Multiple variations request
  const variationMatch = lower.match(
    /(?:crie|criar|gere|gerar|faça|fazer|mais)\s+(\d+|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:vers[oõ]es|varia[cç][oõ]es|reels)/i,
  );
  if (variationMatch) {
    const count = clamp(extractNumber(variationMatch[1]) ?? 3, 2, 10);
    return {
      kind: 'generate_variations',
      count,
      summary: `Gerando ${count} versões com ganchos, textos e estilos diferentes.`,
    };
  }

  const currentDesign = project?.design;
  const currentBanner: ReelsBannerConfig = {
    ...defaultBanner(),
    ...(currentDesign?.banner ?? {}),
  };
  const designPatch: Partial<ReelsDesign> = {};
  const bannerPatch: Partial<ReelsBannerConfig> = {};
  const changes: string[] = [];

  // 4. Aspect ratio / Format
  const formatMap: Array<{ test: RegExp; ratio: ReelsAspectRatio; label: string }> = [
    { test: /\b(9:16|stories|story|reels|tiktok)\b/i, ratio: '9:16', label: '9:16 (Stories/Reels)' },
    { test: /\b(4:5|feed vertical)\b/i, ratio: '4:5', label: '4:5 (Feed vertical)' },
    { test: /\b(1:1|quadrad[oa])\b/i, ratio: '1:1', label: '1:1 (Feed quadrado)' },
    { test: /\b(16:9|youtube|horizontal)\b/i, ratio: '16:9', label: '16:9 (Horizontal)' },
  ];
  for (const fmt of formatMap) {
    if (fmt.test.test(lower)) {
      designPatch.aspectRatio = fmt.ratio;
      changes.push(`formato ajustado para ${fmt.label}`);
      break;
    }
  }

  // 5. Banner text replacement / addition
  const textPatterns = [
    /(?:troque|mude|altere|coloque|adicione|escreva|defina)\s+(?:o\s+texto|a\s+faixa|uma\s+faixa(?:\s+com)?|o\s+t[ií]tulo)\s+(?:para|como|com)?\s*["""']?([^"""'\n]+)["""']?/i,
    /(?:faixa|chamada)\s+(?:dizendo|com\s+o\s+texto|com)\s+["""']?([^"""'\n]+)["""']?/i,
  ];
  for (const pattern of textPatterns) {
    const m = text.match(pattern);
    if (m?.[1]?.trim()) {
      bannerPatch.enabled = true;
      bannerPatch.text = m[1].trim().replace(/[.!?]+$/, '');
      changes.push(`texto da faixa atualizado para "${bannerPatch.text}"`);
      break;
    }
  }

  // 6. Banner vertical position
  if (/(mais\s+para\s+cima|subir|para\s+cima|no\s+topo|em\s+cima)/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.verticalPosition = /topo/i.test(lower)
      ? 18
      : clamp(currentBanner.verticalPosition - 14, 12, 88);
    changes.push('faixa movida para cima');
  } else if (/(mais\s+para\s+baixo|descer|para\s+baixo|embaixo|rodap[eé])/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.verticalPosition = /rodap[eé]/i.test(lower)
      ? 80
      : clamp(currentBanner.verticalPosition + 14, 12, 88);
    changes.push('faixa movida para baixo');
  } else if (/(centraliz|no\s+meio|no\s+centro)/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.verticalPosition = 50;
    changes.push('faixa centralizada');
  }

  // 7. Banner colors & opacity
  if (/fundo\s+preto/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.backgroundColor = '#09090b';
    changes.push('fundo da faixa em preto');
  } else if (/fundo\s+branco/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.backgroundColor = '#ffffff';
    changes.push('fundo da faixa em branco');
  } else if (/fundo\s+vermelho/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.backgroundColor = '#e53950';
    changes.push('fundo da faixa em vermelho');
  }

  if (/texto\s+branco/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.textColor = '#ffffff';
    changes.push('texto em branco');
  } else if (/texto\s+preto/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.textColor = '#09090b';
    changes.push('texto em preto');
  }

  if (/transparente/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.backgroundOpacity = /sem\s+fundo|100%\s+transparente/i.test(lower) ? 0 : 48;
    changes.push('transparência da faixa ajustada');
  }

  // 8. Banner timing
  const firstSecMatch = lower.match(/primeiros?\s+(\d+|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s+segundos?/i);
  if (firstSecMatch) {
    const secs = clamp(extractNumber(firstSecMatch[1]) ?? 5, 1, 120);
    bannerPatch.enabled = true;
    bannerPatch.startTime = 0;
    bannerPatch.endTime = secs;
    changes.push(`faixa visível nos primeiros ${secs}s`);
  } else if (/todo\s+o\s+v[ií]deo|tempo\s+todo/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.startTime = 0;
    bannerPatch.endTime = 0;
    changes.push('faixa visível durante todo o vídeo');
  }

  // 9. Trim start
  const trimMatch = lower.match(/(?:retir[ae]|cort[ae]|remov[ae])\s+os\s+primeiros?\s+(\d+|um|uma|dois|duas|tr[eê]s|quatro|cinco)\s+segundos?/i);
  if (trimMatch) {
    const secs = clamp(extractNumber(trimMatch[1]) ?? 3, 1, 60);
    designPatch.trimStart = (currentDesign?.trimStart ?? 0) + secs;
    changes.push(`corte inicial ajustado para ${designPatch.trimStart}s`);
  }

  // 10. Captions & style presets
  if (/legendas?\s+autom[aá]ticas?|ativar\s+legendas?/i.test(lower)) {
    designPatch.showCaptions = true;
    changes.push('legendas automáticas ativadas');
  }
  if (/mais\s+sofisticad/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.fontFamily = 'Georgia';
    bannerPatch.backgroundColor = '#09090b';
    bannerPatch.backgroundOpacity = 70;
    bannerPatch.borderWidth = 1;
    bannerPatch.borderColor = '#d4af37';
    changes.push('estética sofisticada aplicada');
  } else if (/mais\s+comercial|mais\s+din[aâ]mic/i.test(lower)) {
    bannerPatch.enabled = true;
    bannerPatch.fontFamily = 'Sora';
    bannerPatch.backgroundColor = '#e53950';
    bannerPatch.backgroundOpacity = 92;
    bannerPatch.textColor = '#ffffff';
    bannerPatch.animation = 'zoom';
    changes.push('estética comercial dinâmica aplicada');
  }

  if (Object.keys(bannerPatch).length > 0) {
    designPatch.banner = { ...currentBanner, ...bannerPatch };
  }

  if (changes.length === 0) return null;

  return {
    kind: 'edit_design',
    designPatch,
    summary: `Feito: ${changes.join(', ')}.`,
  };
}
