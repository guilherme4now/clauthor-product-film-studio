/**
 * AI Conflict Analysis over REAL trademark & domain lookup results.
 * Uses the existing Lovable AI Gateway + failover chain.
 * Strict rule: analyzes ONLY the real records returned by INPI, WIPO and RDAP;
 * never invents registrations and never declares a mark "free" or "guaranteed".
 */
import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
} from '@lovable.dev/ai-gateway';
import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import { TRADEMARK_DISCLAIMER } from './domain';
import type { DomainCheckResult } from './domain-check';
import type { NameTrademarkReport } from './trademark-search';
import type { InternationalSearchResult } from './international-trademark.server';
import { parseJson } from './name-generator.server';

const MODEL = 'google/gemini-3.8-flash';

export type TrademarkAiAnalysis = {
  summary: string;
  conflictHighlights: string[];
  segmentNotes: string;
  recommendations: string[];
  model: string;
  generatedAt: string;
  disclaimer: string;
};

const SYSTEM = `Você é especialista em estratégia de marcas e propriedade industrial da CLauthor.
Analise EXCLUSIVAMENTE os resultados reais fornecidos das consultas (INPI, WIPO Internacional e Domínios RDAP) em relação ao segmento informado.
Regras obrigatórias:
- NUNCA afirme que uma marca está "livre", "aprovada" ou "garantida para registro".
- NUNCA invente registros, processos ou titulares que não estejam nos dados enviados.
- Deixe claro quando uma fonte não respondeu ou ainda não foi configurada/importada.
- Responda APENAS com JSON válido: {"summary":"...","conflictHighlights":["..."],"segmentNotes":"...","recommendations":["..."]}`;

export function buildDeterministicFallbackAnalysis(input: {
  query: string;
  inpi: NameTrademarkReport;
  international: InternationalSearchResult;
  domains: DomainCheckResult[];
}): TrademarkAiAnalysis {
  const notes: string[] = [];
  if (!input.inpi.baseLoaded) {
    notes.push('INPI: base oficial de dados abertos ainda não foi importada neste servidor.');
  } else if (input.inpi.matches.length === 0) {
    notes.push(`INPI: nenhuma colidência encontrada na base importada (${input.inpi.baseVersion}).`);
  } else {
    const sameClass = input.inpi.matches.filter((m) => m.sameClass).length;
    notes.push(
      `INPI: ${input.inpi.matches.length} registro(s) semelhante(s) encontrado(s) (${sameClass} na mesma classe de Nice).`,
    );
  }

  if (input.international.status === 'ok') {
    notes.push(`WIPO Internacional: ${input.international.matches.length} ocorrência(s) retornada(s).`);
  } else {
    notes.push(`WIPO Internacional: ${input.international.message ?? 'fonte não disponível no momento.'}`);
  }

  const avail = input.domains.filter((d) => d.status === 'available').map((d) => d.domain);
  const taken = input.domains.filter((d) => d.status === 'registered').map((d) => d.domain);
  if (avail.length > 0) notes.push(`Domínios disponíveis via RDAP: ${avail.join(', ')}.`);
  if (taken.length > 0) notes.push(`Domínios já registrados via RDAP: ${taken.join(', ')}.`);
  if (avail.length === 0 && taken.length === 0) {
    notes.push('Domínios: consulta RDAP não respondeu neste momento.');
  }

  return {
    summary: `Análise preliminar consolidada para "${input.query}" considerando apenas as fontes que responderam.`,
    conflictHighlights: notes,
    segmentNotes: `Classes de Nice avaliadas: ${input.inpi.classesSearched.map((c) => `NCL ${c}`).join(', ') || 'não especificadas'}.`,
    recommendations: [
      'Confira o nome diretamente nos portais oficiais (INPI pePI e WIPO Global Brand Database) antes de protocolar.',
      'Consulte um advogado ou agente de propriedade industrial para parecer definitivo.',
    ],
    model: 'deterministic-fallback',
    generatedAt: new Date().toISOString(),
    disclaimer: TRADEMARK_DISCLAIMER,
  };
}

export async function analyzeTrademarkResultsWithAi(input: {
  query: string;
  segment: string;
  inpi: NameTrademarkReport;
  international: InternationalSearchResult;
  domains: DomainCheckResult[];
}): Promise<TrademarkAiAnalysis> {
  const prompt = JSON.stringify(
    {
      brandName: input.query,
      segment: input.segment,
      inpi: {
        baseLoaded: input.inpi.baseLoaded,
        baseVersion: input.inpi.baseVersion,
        risk: input.inpi.risk,
        classesSearched: input.inpi.classesSearched,
        matches: input.inpi.matches.slice(0, 10).map((m) => ({
          mark: m.mark,
          processNumber: m.processNumber,
          niceClasses: m.niceClasses,
          sameClass: m.sameClass,
          status: m.status,
          holder: m.holder,
          reason: m.reasonText,
        })),
      },
      international: {
        source: input.international.source,
        status: input.international.status,
        message: input.international.message,
        matches: input.international.matches.slice(0, 10).map((m) => ({
          mark: m.mark,
          country: m.country,
          niceClasses: m.niceClasses,
          status: m.status,
          holder: m.holder,
        })),
      },
      domains: input.domains.map((d) => ({ domain: d.domain, status: d.status, source: d.source })),
    },
    null,
    2,
  );

  let rawText: string | null = null;
  let model = MODEL;
  try {
    const res = await generateChatCompletion({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt },
      ],
    });
    const content = res.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content.trim()) rawText = content;
  } catch (err) {
    const gw = err instanceof RateLimitError || err instanceof PaymentRequiredError || err instanceof GatewayError;
    if (!gw) console.error('[brand-launch:trademark-ai]', err);
    const backup = await generateChatWithFailover({
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt },
      ],
      jsonMode: true,
    });
    if (backup.ok) {
      rawText = backup.text;
      model = 'failover';
    }
  }

  const parsed = rawText ? (parseJson(rawText) as Record<string, unknown> | null) : null;
  if (!parsed || typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
    return buildDeterministicFallbackAnalysis(input);
  }

  const strList = (v: unknown) =>
    Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, 6) : [];

  return {
    summary: parsed.summary.trim().slice(0, 500),
    conflictHighlights: strList(parsed.conflictHighlights),
    segmentNotes: typeof parsed.segmentNotes === 'string' ? parsed.segmentNotes.trim().slice(0, 350) : '',
    recommendations: strList(parsed.recommendations),
    model,
    generatedAt: new Date().toISOString(),
    disclaimer: TRADEMARK_DISCLAIMER,
  };
}
