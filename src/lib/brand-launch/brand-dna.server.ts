import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandBrief, BrandNameOption } from './domain';
import { normalizeBrandDNA, type BrandDNA } from './brand-dna';
import { parseJson } from './name-generator.server';

const SYSTEM = `Você é diretor de branding sênior da CLauthor.
Crie o Brand DNA completo e coerente para a marca aprovada pelo cliente.
Responda APENAS com JSON válido (sem markdown, sem comentários).
Use fontes reais disponíveis no Google Fonts em typography.headings e typography.body.
Em colorPalette, forneça exatamente 4 cores em formato hexadecimal #RRGGBB com roles: primary, secondary, accent e neutral.
Não invente certificações, prêmios ou registro no INPI. Preserve literalmente o segmento e a especialidade confirmados. O diferencial informado é dado do cliente, não uma autorização para inventar cardápios, serviços, credenciais, resultados ou preços. Crie direção visual própria e respeite a origem cultural sem caricaturas.`;

export interface BrandDnaGenerator {
  generate(input: {
    brief: BrandBrief;
    approvedName: BrandNameOption;
    positioning: string;
    prevVersion?: number;
  }): Promise<{ dna: BrandDNA; model: string }>;
}

async function completeJson(userPrompt: string): Promise<{ text: string; model: string } | null> {
  const res = await generateChatWithFailover({
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: userPrompt },
    ],
    jsonMode: true,
  });
  if (res.ok && res.text.trim()) {
    return { text: res.text, model: `${res.provider}:${res.model}` };
  }
  return null;
}

export const aiBrandDnaGenerator: BrandDnaGenerator = {
  async generate({ brief, approvedName, positioning, prevVersion = 0 }) {
    const userPrompt = [
      `Nome aprovado da marca: ${approvedName.name}`,
      approvedName.meaning ? `Significado do nome: ${approvedName.meaning}` : '',
      approvedName.concept ? `Conceito do nome: ${approvedName.concept}` : '',
      approvedName.rationale ? `Explicação estratégica: ${approvedName.rationale}` : '',
      brief.segment ? `Segmento confirmado: ${brief.segment}` : '',
      brief.specialty ? `Especialidade confirmada (regra prioritária): ${brief.specialty}` : '',
      brief.differential ? `Diferencial informado pelo cliente: ${brief.differential}` : '',
      `Negócio: ${brief.brief}`,
      brief.audience ? `Público-alvo: ${brief.audience}` : '',
      brief.region ? `Região: ${brief.region}` : '',
      brief.style.length ? `Estilo desejado: ${brief.style.join(', ')}` : '',
      brief.desiredPersonality?.length ? `Personalidade desejada: ${brief.desiredPersonality.join(', ')}` : '',
      brief.requiredWords?.length ? `Palavras importantes: ${brief.requiredWords.join(', ')}` : '',
      brief.forbiddenWords?.length ? `Palavras proibidas: ${brief.forbiddenWords.join(', ')}` : '',
      brief.priceRange ? `Faixa de preço: ${brief.priceRange}` : '',
      `Posicionamento: ${brief.positioning || positioning}`,
      `Idioma: ${brief.locale}. Mercado: ${brief.market}.`,
      '',
      'Responda com JSON contendo exatamente as chaves:',
      '{"name","segment","category","description","audience","positioning","valueProposition","values":[],"personality":[],"keywords":[],"archetype","toneOfVoice","toneOfVoiceTags":[],"wordsToUse":[],"wordsToAvoid":[],"slogan","shortManifesto","visualDirection","colorPalette":[{"name","hex":"#RRGGBB","role":"primary|secondary|accent|neutral"}],"colors":{"primary":"#RRGGBB","secondary":["#RRGGBB"],"background":"#RRGGBB","text":"#RRGGBB","forbidden":[]},"typography":{"headings","body","accent","notes"},"logoDirection","logoRules":{"minSizePx":24,"allowTextInsideSymbol":false,"notes":""},"photographyStyle","illustrationStyle","visualStyle":{"aesthetic":"","lighting":"","texture":"","composition":""},"socialRules":{"maxWordsPerArt":18,"ctaStyle":"","doNotInventData":true},"usageRules":[]}',
    ]
      .filter(Boolean)
      .join('\n');

    const result = await completeJson(userPrompt);
    const parsed = result ? parseJson(result.text) : {};
    const dna = normalizeBrandDNA(
      parsed ?? {},
      {
        name: approvedName.name,
        brief: brief.brief,
        segment: brief.segment,
        specialty: brief.specialty,
        differential: brief.differential,
        audience: brief.audience,
        positioning: brief.positioning || positioning,
        keywords: brief.requiredWords,
      },
      prevVersion,
    );
    if (!dna) {
      throw new Error('Não foi possível montar o Brand DNA agora. Tente novamente.');
    }
    return { dna, model: result ? result.model : 'deterministic-fallback' };
  },
};
