import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
} from '@lovable.dev/ai-gateway';
import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandBrief, BrandNameOption } from './domain';
import { normalizeBrandDNA, type BrandDNA } from './brand-dna';
import { parseJson } from './name-generator.server';

const MODEL = 'google/gemini-3.8-flash';

const SYSTEM = `Você é diretor de branding sênior da CLauthor.
Crie o Brand DNA completo e coerente para a marca aprovada pelo cliente.
Responda APENAS com JSON válido (sem markdown, sem comentários).
Use fontes reais disponíveis no Google Fonts em typography.headings e typography.body.
Em colorPalette, forneça exatamente 4 cores em formato hexadecimal #RRGGBB com roles: primary, secondary, accent e neutral.
Não invente certificações, prêmios ou registro no INPI.`;

export interface BrandDnaGenerator {
  generate(input: {
    brief: BrandBrief;
    approvedName: BrandNameOption;
    positioning: string;
    prevVersion?: number;
  }): Promise<{ dna: BrandDNA; model: string }>;
}

async function completeJson(userPrompt: string): Promise<{ text: string; model: string }> {
  try {
    const res = await generateChatCompletion({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: userPrompt },
      ],
    });
    const c = res.choices?.[0]?.message?.content;
    if (typeof c === 'string' && c.trim()) return { text: c, model: MODEL };
    throw new Error('empty');
  } catch (error) {
    const gatewayIssue =
      error instanceof RateLimitError || error instanceof PaymentRequiredError || error instanceof GatewayError;
    if (!gatewayIssue && !(error instanceof Error && error.message === 'empty')) {
      console.error('[brand-dna] unexpected AI error', error);
    }
    const backup = await generateChatWithFailover({
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: userPrompt },
      ],
      jsonMode: true,
    });
    if (backup.ok) return { text: backup.text, model: 'failover' };
    throw new Error('Não foi possível gerar o Brand DNA agora. Tente novamente em instantes.');
  }
}

export const aiBrandDnaGenerator: BrandDnaGenerator = {
  async generate({ brief, approvedName, positioning, prevVersion = 0 }) {
    const userPrompt = [
      `Nome aprovado da marca: ${approvedName.name}`,
      approvedName.concept ? `Conceito do nome: ${approvedName.concept}` : '',
      approvedName.rationale ? `Explicação estratégica: ${approvedName.rationale}` : '',
      `Negócio: ${brief.brief}`,
      brief.audience ? `Público-alvo: ${brief.audience}` : '',
      brief.region ? `Região: ${brief.region}` : '',
      brief.style.length ? `Estilo desejado: ${brief.style.join(', ')}` : '',
      brief.priceRange ? `Faixa de preço: ${brief.priceRange}` : '',
      `Posicionamento: ${positioning}`,
      `Idioma: ${brief.locale}. Mercado: ${brief.market}.`,
      '',
      'Responda com JSON contendo exatamente as chaves:',
      '{"name","category","description","audience","positioning","valueProposition","personality":[],"archetype","toneOfVoice","wordsToUse":[],"wordsToAvoid":[],"slogan","shortManifesto","visualDirection","colorPalette":[{"name","hex":"#RRGGBB","role":"primary|secondary|accent|neutral"}],"typography":{"headings","body","notes"},"logoDirection","photographyStyle","illustrationStyle","usageRules":[]}',
    ]
      .filter(Boolean)
      .join('\n');

    const { text, model } = await completeJson(userPrompt);
    const dna = normalizeBrandDNA(
      parseJson(text),
      { name: approvedName.name, brief: brief.brief, audience: brief.audience, positioning },
      prevVersion,
    );
    if (!dna) {
      throw new Error('A IA não retornou um Brand DNA válido. Tente gerar novamente.');
    }
    return { dna, model };
  },
};
