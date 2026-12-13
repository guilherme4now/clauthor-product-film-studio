import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
} from '@lovable.dev/ai-gateway';
import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandBrief, NameRefineMode } from './domain';

/** Port so the pipeline can be tested without calling a model. */
export interface BrandNameGenerator {
  positioning(brief: BrandBrief): Promise<{ text: string; model: string }>;
  names(input: {
    brief: BrandBrief;
    positioning: string;
    mode: NameRefineMode;
    focus?: string;
    exclude: string[];
    count: number;
  }): Promise<{ raw: unknown; model: string }>;
}

const MODEL = 'google/gemini-3.8-flash';

const SYSTEM = `Você é diretor de estratégia de marca da CLauthor. Responda sempre em JSON válido, sem markdown.
Regras: não invente dados de mercado, não afirme disponibilidade de registro, domínio ou marca; apenas sugira.
Nomes devem ser pronunciáveis, sem ofensas ou duplo sentido ruim no idioma e mercado informados, e não copiar marcas famosas.`;

const MODE_HINT: Record<NameRefineMode, string> = {
  more: 'Traga opções novas e variadas.',
  sophisticated: 'Priorize nomes sofisticados, elegantes, de aparência premium.',
  shorter: 'Priorize nomes curtos (até 7 letras), fáceis de lembrar.',
  portuguese: 'Priorize nomes em português ou com raiz portuguesa.',
  international: 'Priorize nomes internacionais, fáceis de pronunciar em vários idiomas.',
  positioning: 'Siga rigorosamente o posicionamento pedido pelo cliente.',
};

function briefText(b: BrandBrief): string {
  return [
    `Negócio: ${b.brief}`,
    b.audience && `Público: ${b.audience}`,
    b.region && `Região: ${b.region}`,
    b.style.length ? `Estilo: ${b.style.join(', ')}` : '',
    b.priceRange && `Faixa de preço: ${b.priceRange}`,
    `Idioma: ${b.locale}. Mercado: ${b.market}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function complete(system: string, user: string): Promise<{ text: string; model: string }> {
  try {
    const res = await generateChatCompletion({
      model: MODEL,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    const c = res.choices?.[0]?.message?.content;
    if (typeof c === 'string' && c.trim()) return { text: c, model: MODEL };
    throw new Error('empty');
  } catch (error) {
    const gatewayIssue =
      error instanceof RateLimitError || error instanceof PaymentRequiredError || error instanceof GatewayError;
    if (!gatewayIssue && !(error instanceof Error && error.message === 'empty')) {
      console.error('[brand-launch] unexpected AI error', error);
    }
    const backup = await generateChatWithFailover({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      jsonMode: true,
    });
    if (backup.ok) return { text: backup.text, model: 'failover' };
    throw new Error('Não foi possível falar com a IA agora. Tente retomar em instantes.');
  }
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim());
  } catch {
    return null;
  }
}

export const aiBrandNameGenerator: BrandNameGenerator = {
  async positioning(brief) {
    const { text, model } = await complete(
      SYSTEM,
      `${briefText(brief)}\n\nDefina o posicionamento em 1 ou 2 frases (máx. 300 caracteres) e responda {"positioning": "..."}.`,
    );
    const parsed = parseJson(text) as { positioning?: unknown } | null;
    const p = typeof parsed?.positioning === 'string' ? parsed.positioning.trim() : '';
    if (!p) throw new Error('A IA não retornou um posicionamento válido. Tente retomar.');
    return { text: p.slice(0, 300), model };
  },
  async names({ brief, positioning, mode, focus, exclude, count }) {
    const { text, model } = await complete(
      SYSTEM,
      `${briefText(brief)}\nPosicionamento: ${positioning}\n\n${MODE_HINT[mode]}${focus ? ` Posicionamento pedido: ${focus}.` : ''}
${exclude.length ? `Não repita: ${exclude.slice(0, 60).join(', ')}.` : ''}
Gere exatamente ${count} nomes. Responda {"names":[{"name","rationale","pronunciation","concept","personality":[],"scores":{"differentiation":0-100,"memorability":0-100,"segmentFit":0-100},"linguisticRisks":[],"domainSuggestions":["nome.com.br"]}]}.
Os scores são estimativas qualitativas suas, seja crítico. Em linguisticRisks liste riscos reais ou [] se não vê nenhum.`,
    );
    return { raw: parseJson(text), model };
  },
};
