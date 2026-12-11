import type { AlbumSubjectType } from '@/lib/studio/albums-catalog';

export type DetectedPhotoSubject =
  | 'homem'
  | 'mulher'
  | 'bebe'
  | 'produto'
  | 'pet'
  | 'familia'
  | 'uncertain';

export type PhotoValidationStatus = 'approved' | 'blocked' | 'needs_confirmation';

export interface PhotoValidationResult {
  status: PhotoValidationStatus;
  detected: DetectedPhotoSubject;
  targetCategory: AlbumSubjectType;
  confidence: number;
  title: string;
  message: string;
  suggestion?: string;
  suggestedCategory?: AlbumSubjectType;
  canConfirmOverride: boolean;
}

const CATEGORY_LABELS: Record<AlbumSubjectType, string> = {
  homem: 'Masculino (Homem)',
  mulher: 'Feminino (Mulher)',
  bebe: 'Bebê / Infantil',
  produto: 'Produtos',
  pet: 'Pet',
  familia: 'Casal / Família',
};

const DETECTED_LABELS: Record<DetectedPhotoSubject, string> = {
  homem: 'um homem',
  mulher: 'uma mulher',
  bebe: 'um bebê ou criança',
  produto: 'um produto ou objeto',
  pet: 'um pet (animal)',
  familia: 'mais de uma pessoa (casal/família)',
  uncertain: 'um assunto difícil de identificar com certeza',
};

/** Minimum confidence threshold required to hard-block an incompatible photo. */
export const PHOTO_BLOCK_CONFIDENCE_THRESHOLD = 0.72;

/**
 * Pure compatibility evaluator between a visually detected photo subject and the chosen Studio album/flow.
 *
 * Rules:
 * - Never blocks automatically when confidence is low or subject is uncertain (asks for confirmation instead).
 * - Respects legitimate portraits without enforcing stereotypes.
 * - Strictly blocks clear cross-category mismatches (e.g., adult in baby flow, person in product flow, product in people flow).
 */
export function evaluatePhotoCategoryCompatibility(input: {
  detected: DetectedPhotoSubject;
  targetCategory: AlbumSubjectType;
  confidence: number;
}): PhotoValidationResult {
  const { detected, targetCategory } = input;
  const confidence = Math.max(0, Math.min(1, Number.isFinite(input.confidence) ? input.confidence : 0));

  // Direct match
  if (detected === targetCategory) {
    return {
      status: 'approved',
      detected,
      targetCategory,
      confidence,
      title: 'Foto compatível',
      message: `Foto validada para o álbum ${CATEGORY_LABELS[targetCategory]}.`,
      canConfirmOverride: false,
    };
  }

  // Family albums legitimately accept couples, families, adults or babies
  if (
    targetCategory === 'familia' &&
    (detected === 'homem' || detected === 'mulher' || detected === 'bebe')
  ) {
    return {
      status: 'approved',
      detected,
      targetCategory,
      confidence,
      title: 'Foto compatível',
      message: `Foto aceita para o álbum ${CATEGORY_LABELS.familia}.`,
      canConfirmOverride: false,
    };
  }

  // Uncertain or low-confidence detection: NEVER hard-block silently — ask user gently
  if (detected === 'uncertain' || confidence < PHOTO_BLOCK_CONFIDENCE_THRESHOLD) {
    return {
      status: 'needs_confirmation',
      detected,
      targetCategory,
      confidence,
      title: 'Confirme se a foto combina com este álbum',
      message: `Não conseguimos confirmar automaticamente se esta foto corresponde ao álbum ${CATEGORY_LABELS[targetCategory]}.`,
      suggestion: 'Você pode enviar outra foto mais nítida ou confirmar para continuar mesmo assim.',
      canConfirmOverride: true,
    };
  }

  // Adult/couple photo in Homem/Mulher: ask confirmation instead of hard-blocking (e.g., person with partner in frame)
  if (
    detected === 'familia' &&
    (targetCategory === 'homem' || targetCategory === 'mulher')
  ) {
    return {
      status: 'needs_confirmation',
      detected,
      targetCategory,
      confidence,
      title: 'Várias pessoas na foto',
      message: `Identificamos mais de uma pessoa nesta imagem, mas você escolheu o álbum individual ${CATEGORY_LABELS[targetCategory]}.`,
      suggestion: 'Para melhor resultado, envie uma foto individual ou confirme se deseja usar esta mesmo assim.',
      suggestedCategory: 'familia',
      canConfirmOverride: true,
    };
  }

  // Clear cross-category mismatch -> block BEFORE consuming any credits
  const suggestedCategory: AlbumSubjectType | undefined =
    detected === 'homem' ||
    detected === 'mulher' ||
    detected === 'bebe' ||
    detected === 'produto' ||
    detected === 'pet' ||
    detected === 'familia'
      ? detected
      : undefined;

  let message = `Esta foto parece mostrar ${DETECTED_LABELS[detected]}, que não é compatível com o álbum ${CATEGORY_LABELS[targetCategory]}.`;
  let suggestion = suggestedCategory
    ? `Envie uma foto adequada para ${CATEGORY_LABELS[targetCategory]} ou troque para o álbum ${CATEGORY_LABELS[suggestedCategory]}.`
    : `Envie uma foto compatível com ${CATEGORY_LABELS[targetCategory]}.`;

  if (targetCategory === 'produto') {
    message = `Identificamos ${DETECTED_LABELS[detected]} nesta imagem, mas você está na área de Produtos.`;
    suggestion =
      'Envie uma foto focada no produto ou escolha um álbum de pessoas/pets para usar esta fotografia.';
  } else if (detected === 'produto') {
    message = `Identificamos um produto/objeto nesta imagem, mas você escolheu o álbum ${CATEGORY_LABELS[targetCategory]}.`;
    suggestion =
      'Para criar fotos do seu produto, selecione a opção "Seu Produto". Para este álbum, envie uma foto compatível.';
  } else if (targetCategory === 'bebe') {
    message = `Esta foto não parece ser de um bebê ou criança, mas você selecionou o álbum ${CATEGORY_LABELS.bebe}.`;
    suggestion =
      'Envie uma foto do bebê ou troque para o álbum compatível com esta fotografia.';
  } else if (detected === 'bebe') {
    message = `Identificamos um bebê ou criança nesta foto, mas você escolheu o álbum ${CATEGORY_LABELS[targetCategory]}.`;
    suggestion =
      'Troque para o álbum Bebê para gerar cenários infantis ou envie uma foto compatível com o álbum atual.';
  }

  return {
    status: 'blocked',
    detected,
    targetCategory,
    confidence,
    title: 'Foto incompatível com o álbum escolhido',
    message,
    suggestion,
    suggestedCategory,
    canConfirmOverride: false,
  };
}

/** Checks if an already-uploaded photo from `fromCategory` can safely stay when switching to `toCategory`. */
export function areStudioCategoriesCompatible(
  fromCategory: AlbumSubjectType | null | undefined,
  toCategory: AlbumSubjectType,
): boolean {
  if (!fromCategory) return true;
  if (fromCategory === toCategory) return true;
  if (toCategory === 'familia' && (fromCategory === 'homem' || fromCategory === 'mulher' || fromCategory === 'bebe')) {
    return true;
  }
  return false;
}
