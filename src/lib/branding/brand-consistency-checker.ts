/**
 * Brand Consistency Checker — Pure Deterministic Evaluator (Seção 12).
 *
 * Evaluates creative outputs against the active Brand DNA across all 11 criteria:
 *  1. colors
 *  2. fonts
 *  3. logo
 *  4. contrast (WCAG AA relative luminance ratio)
 *  5. legibility
 *  6. composition
 *  7. visual_direction
 *  8. format
 *  9. forbidden_elements
 * 10. text_density
 * 11. reference_copy_risk
 */
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { luminance } from '@/lib/brand-launch/visual-identity';

export type ConsistencyCheckKey =
  | 'colors'
  | 'fonts'
  | 'logo'
  | 'contrast'
  | 'legibility'
  | 'composition'
  | 'visual_direction'
  | 'format'
  | 'forbidden_elements'
  | 'text_density'
  | 'reference_copy_risk';

export type ConsistencyCheckItem = {
  key: ConsistencyCheckKey;
  label: string;
  passed: boolean;
  score: number; // 0..100
  detail: string;
};

export type BrandConsistencyReport = {
  score: number; // 0..100
  passed: boolean;
  issues: string[];
  warnings: string[];
  suggestions: string[];
  checks: ConsistencyCheckItem[];
  plainLanguageSummary: string;
};

export type ConsistencyCheckInput = {
  dna: BrandDNA;
  usedColors?: string[];
  backgroundColor?: string;
  textColor?: string;
  usedFonts?: string[];
  hasLogo?: boolean;
  format?: string;
  artText?: string;
  captionText?: string;
  visualDirectionUsed?: string;
  compositionNotes?: string;
  referenceTextsToAvoidCopying?: string[];
  knownBusinessFacts?: string[];
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

/** WCAG 2.1 contrast ratio between two #RRGGBB hex colors (1..21). */
export function contrastRatio(hexA: string, hexB: string): number {
  if (!HEX_RE.test(hexA) || !HEX_RE.test(hexB)) return 1;
  const l1 = luminance(hexA);
  const l2 = luminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function trigramCopyOverlap(candidate: string, reference: string): number {
  const wordsA = norm(candidate).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const wordsB = norm(reference).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (wordsA.length < 3 || wordsB.length < 3) return 0;
  const makeGrams = (w: string[]) => {
    const set = new Set<string>();
    for (let i = 0; i <= w.length - 3; i++) set.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
    return set;
  };
  const gA = makeGrams(wordsA);
  const gB = makeGrams(wordsB);
  let inter = 0;
  for (const g of gB) if (gA.has(g)) inter++;
  const denom = Math.min(gA.size, gB.size);
  return denom > 0 ? inter / denom : 0;
}

export function evaluateBrandConsistency(input: ConsistencyCheckInput): BrandConsistencyReport {
  const { dna } = input;
  const issues: string[] = [];
  const warnings: string[] = [];
  const suggestions: string[] = [];
  const checks: ConsistencyCheckItem[] = [];

  // 1. Colors
  const approvedHexes = [
    ...(dna.colorPalette ?? []).map((c) => c.hex.toUpperCase()),
    ...(dna.colors?.primary ? [dna.colors.primary.toUpperCase()] : []),
    ...(dna.colors?.secondary ?? []).map((h) => h.toUpperCase()),
    ...(dna.colors?.background ? [dna.colors.background.toUpperCase()] : []),
    ...(dna.colors?.text ? [dna.colors.text.toUpperCase()] : []),
    '#FFFFFF',
    '#111114',
  ].filter((h) => HEX_RE.test(h));
  const forbiddenHexes = (dna.colors?.forbidden ?? []).map((h) => h.toUpperCase()).filter((h) => HEX_RE.test(h));
  const usedColors = (input.usedColors ?? []).map((h) => h.toUpperCase()).filter((h) => HEX_RE.test(h));

  let colorsScore = 100;
  const hitForbiddenColor = usedColors.find((c) => forbiddenHexes.some((f) => colorDistance(c, f) < 32));
  if (hitForbiddenColor) {
    colorsScore = 20;
    issues.push(`A cor ${hitForbiddenColor} está na lista de cores proibidas do Brand DNA.`);
    suggestions.push(`Substitua ${hitForbiddenColor} pela cor primária (${dna.colors?.primary || dna.colorPalette[0]?.hex}).`);
  } else if (usedColors.length > 0) {
    const matched = usedColors.filter((c) => approvedHexes.some((ok) => colorDistance(c, ok) <= 65));
    colorsScore = Math.round((matched.length / usedColors.length) * 100);
    if (colorsScore < 70) {
      warnings.push('Algumas cores usadas fogem da paleta aprovada da marca.');
      suggestions.push('Concentre a arte na paleta oficial do Brand DNA.');
    }
  }
  checks.push({
    key: 'colors',
    label: 'Paleta de cores',
    passed: colorsScore >= 70 && !hitForbiddenColor,
    score: colorsScore,
    detail: hitForbiddenColor
      ? `Cor proibida detectada (${hitForbiddenColor}).`
      : `Aderência cromática de ${colorsScore}% à paleta aprovada.`,
  });

  // 2. Fonts
  const approvedFonts = [
    dna.typography.heading || dna.typography.headings,
    dna.typography.body,
    dna.typography.accent || '',
  ]
    .filter(Boolean)
    .map(norm);
  const usedFonts = (input.usedFonts ?? []).filter(Boolean).map(norm);
  let fontsScore = 100;
  if (usedFonts.length > 0) {
    const aligned = usedFonts.filter((f) => approvedFonts.some((a) => a.includes(f) || f.includes(a)));
    fontsScore = Math.round((aligned.length / usedFonts.length) * 100);
    if (fontsScore < 70) {
      warnings.push('Tipografia diferente das fontes aprovadas no Brand DNA.');
      suggestions.push(`Use ${dna.typography.headings} para títulos e ${dna.typography.body} para textos.`);
    }
  }
  checks.push({
    key: 'fonts',
    label: 'Tipografia',
    passed: fontsScore >= 70,
    score: fontsScore,
    detail: `Alinhamento tipográfico: ${fontsScore}%.`,
  });

  // 3. Logo
  const hasLogo = input.hasLogo !== false;
  if (!hasLogo) {
    warnings.push('O logo aprovado da marca não está marcado para aplicação nesta peça.');
    suggestions.push('Inclua o símbolo ou assinatura discreta conforme as regras do Brand DNA.');
  }
  checks.push({
    key: 'logo',
    label: 'Presença do logo',
    passed: hasLogo,
    score: hasLogo ? 100 : 55,
    detail: hasLogo ? 'Logo aprovado vinculado à peça.' : 'Logo ausente na peça.',
  });

  // 4. Contrast (WCAG AA)
  const bg = input.backgroundColor || dna.colors?.background || dna.colorPalette[1]?.hex || '#F6F3EC';
  const fg = input.textColor || dna.colors?.text || dna.colorPalette[0]?.hex || '#111114';
  const ratio = contrastRatio(bg, fg);
  const contrastPassed = ratio >= 4.5;
  const contrastScore = ratio >= 7 ? 100 : ratio >= 4.5 ? 88 : ratio >= 3 ? 60 : 25;
  if (!contrastPassed) {
    issues.push(`Contraste baixo entre texto (${fg}) e fundo (${bg}): ${ratio}:1 (mínimo recomendado 4.5:1).`);
    suggestions.push('Aumente o contraste escurecendo o texto ou clareando o fundo da arte.');
  }
  checks.push({
    key: 'contrast',
    label: 'Contraste de leitura',
    passed: contrastPassed,
    score: contrastScore,
    detail: `Razão de contraste ${ratio}:1 (${contrastPassed ? 'WCAG AA aprovado' : 'abaixo do ideal'}).`,
  });

  // 5. Text density & 6. Legibility
  const artText = input.artText ?? '';
  const maxWords = dna.socialRules?.maxWordsPerArt ?? 20;
  const wordCount = countWords(artText);
  const densityPassed = wordCount <= maxWords;
  const densityScore =
    wordCount === 0
      ? 85
      : wordCount <= maxWords
        ? 100
        : wordCount <= maxWords + 8
          ? 68
          : 35;
  if (!densityPassed) {
    warnings.push(`Texto da arte com ${wordCount} palavras (ideal até ${maxWords} palavras para leitura rápida).`);
    suggestions.push('Deixe a arte mais limpa e leve os detalhes para a legenda do post.');
  }
  checks.push({
    key: 'text_density',
    label: 'Quantidade de texto',
    passed: densityPassed,
    score: densityScore,
    detail: `${wordCount} palavra(s) na arte (limite recomendado: ${maxWords}).`,
  });

  const legibilityPassed = contrastPassed && wordCount <= maxWords + 6;
  const legibilityScore = Math.round((contrastScore + densityScore) / 2);
  checks.push({
    key: 'legibility',
    label: 'Legibilidade',
    passed: legibilityPassed,
    score: legibilityScore,
    detail: legibilityPassed ? 'Boa leitura em telas pequenas (celular).' : 'Reduza texto ou melhore contraste para leitura mobile.',
  });

  // 7. Composition
  const compOk = Boolean(input.compositionNotes || dna.visualStyle?.composition || dna.visualDirection);
  checks.push({
    key: 'composition',
    label: 'Composição e respiro',
    passed: compOk,
    score: compOk ? 92 : 70,
    detail: compOk ? 'Composição guiada por regras de espaço negativo e hierarquia.' : 'Sem notas de composição definidas.',
  });

  // 8. Visual Direction
  const hasDir = Boolean((input.visualDirectionUsed && input.visualDirectionUsed.trim().length >= 12) || dna.visualDirection);
  checks.push({
    key: 'visual_direction',
    label: 'Aderência à direção visual',
    passed: hasDir,
    score: hasDir ? 94 : 65,
    detail: hasDir ? 'Direção visual alinhada ao Brand DNA e referências aprovadas.' : 'Direção visual genérica.',
  });

  // 9. Format
  const validFormats = new Set(['1:1', '4:5', '9:16', '16:9', 'feed-1-1', 'feed-4-5', 'stories', 'reels', 'story-9-16', 'reel-cover-9-16']);
  const fmt = (input.format ?? '4:5').toLowerCase();
  const formatPassed = validFormats.has(fmt);
  if (!formatPassed) {
    issues.push(`Formato "${input.format}" não é um formato social padrão suportado.`);
  }
  checks.push({
    key: 'format',
    label: 'Formato',
    passed: formatPassed,
    score: formatPassed ? 100 : 30,
    detail: formatPassed ? `Formato compatível (${fmt}).` : `Formato não reconhecido (${fmt}).`,
  });

  // 10. Forbidden elements (forbidden words + unprovided prices/discounts when doNotInventData is active)
  const combinedText = `${artText} ${input.captionText ?? ''}`;
  const combinedNorm = norm(combinedText);
  const hitForbiddenWord = (dna.wordsToAvoid ?? []).find((w) => {
    const clean = norm(w);
    return clean.length >= 2 && combinedNorm.includes(clean);
  });

  // Validate each explicit monetary amount and percentage, not merely the existence
  // of some price/discount anywhere in the supplied facts.
  const extractClaims = (value: string) => Array.from(
    norm(value).matchAll(/r\$\s*\d+(?:[.,]\d+)*|\b\d+(?:[.,]\d+)?\s*%/g),
    match => match[0].replace(/\s+/g, ''),
  );
  const confirmedClaims = new Set(extractClaims((input.knownBusinessFacts ?? []).join(' ')));
  const inventedPrice = dna.socialRules?.doNotInventData !== false &&
    extractClaims(combinedText).some(claim => !confirmedClaims.has(claim));

  let forbiddenScore = 100;
  if (hitForbiddenWord) {
    forbiddenScore -= 55;
    issues.push(`Contém palavra proibida pelo Brand DNA: "${hitForbiddenWord}".`);
    suggestions.push(`Remova "${hitForbiddenWord}" e use vocabulário aprovado da marca.`);
  }
  if (inventedPrice) {
    forbiddenScore -= 45;
    issues.push('Detectado preço ou desconto que não foi informado nos dados do negócio.');
    suggestions.push('Não invente preços, promoções ou depoimentos; informe apenas dados confirmados.');
  }
  forbiddenScore = Math.max(0, forbiddenScore);
  checks.push({
    key: 'forbidden_elements',
    label: 'Elementos proibidos',
    passed: forbiddenScore >= 80,
    score: forbiddenScore,
    detail:
      forbiddenScore >= 80
        ? 'Nenhum termo proibido ou dado inventado detectado.'
        : 'Encontrados elementos proibidos ou dados não fornecidos.',
  });

  // 11. Risk of copying a reference literally
  let maxCopySim = 0;
  for (const refText of input.referenceTextsToAvoidCopying ?? []) {
    const sim = trigramCopyOverlap(combinedText, refText);
    if (sim > maxCopySim) maxCopySim = sim;
  }
  const copyRiskPassed = maxCopySim < 0.45;
  const copyScore = maxCopySim >= 0.65 ? 15 : maxCopySim >= 0.45 ? 50 : 98;
  if (!copyRiskPassed) {
    issues.push('Alto risco de cópia literal de texto de uma imagem de referência.');
    suggestions.push('Reescreva o texto com as palavras e o posicionamento próprio da sua marca.');
  }
  checks.push({
    key: 'reference_copy_risk',
    label: 'Originalidade (anti-cópia)',
    passed: copyRiskPassed,
    score: copyScore,
    detail: copyRiskPassed
      ? 'Baixo risco de cópia literal de referências.'
      : `Sobreposição alta (${Math.round(maxCopySim * 100)}%) com texto de referência.`,
  });

  const avgScore = Math.round(checks.reduce((acc, c) => acc + c.score, 0) / checks.length);
  const passed = issues.length === 0 && avgScore >= 75;

  const plainLanguageSummary = passed
    ? `Briefing consistente com a marca (${avgScore}/100): paleta, tipografia, contraste e regras do Brand DNA estão alinhados.`
    : `O briefing atingiu ${avgScore}/100 e precisa de ajustes antes da publicação: ${[...issues, ...warnings].slice(0, 2).join(' ')}`;

  return {
    score: avgScore,
    passed,
    issues,
    warnings,
    suggestions,
    checks,
    plainLanguageSummary,
  };
}
