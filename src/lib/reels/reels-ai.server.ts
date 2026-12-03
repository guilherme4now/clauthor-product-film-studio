import { GatewayError, PaymentRequiredError, RateLimitError, generateChatCompletion } from '@lovable.dev/ai-gateway';
import { generateChatWithFailover, shouldPreferGoogleAIStudio } from '@/lib/ai/ai-failover.server';
import { normalizeReelsContent, type ReelsAiRequest, type ReelsAiResult } from './reels-ai';

const MODEL = 'google/gemini-3.8-flash';
const string = { type: 'string' };
const strings = { type: 'array', items: string };

const responseSchema = (variationCount: number) => ({
  type: 'object', additionalProperties: false,
  required: ['productionPlan', 'strategy', 'variations', 'copies'],
  properties: {
    productionPlan: string,
    strategy: {
      type: 'object', additionalProperties: false,
      required: ['hook', 'promise', 'structure', 'duration', 'rhythm', 'editing', 'callToAction', 'audience', 'performanceReasons'],
      properties: { hook: string, promise: string, structure: string, duration: string, rhythm: string, editing: string, callToAction: string, audience: string, performanceReasons: string },
    },
    variations: {
      type: 'array', minItems: variationCount, maxItems: variationCount,
      items: {
        type: 'object', additionalProperties: false,
        required: ['name', 'hook', 'onScreenText', 'voiceover', 'scenes', 'editing', 'cta'],
        properties: { name: string, hook: string, onScreenText: string, voiceover: string, scenes: strings, editing: string, cta: string },
      },
    },
    copies: {
      type: 'array', minItems: 4, maxItems: 4,
      items: {
        type: 'object', additionalProperties: false,
        required: ['tone', 'title', 'caption', 'hashtags', 'cta', 'shortDescription', 'longDescription'],
        properties: { tone: { type: 'string', enum: ['educativo', 'emocional', 'direto', 'comercial'] }, title: string, caption: string, hashtags: strings, cta: string, shortDescription: string, longDescription: string },
      },
    },
  },
});

const SYSTEM_PROMPT = `Você coordena o Time de Produção de Reels IA da Clauthor.
Trabalhe como Líder de Produção, Estrategista, Roteirista e Copywriter para criar conteúdo original para Instagram.
Regras obrigatórias:
- Escreva no idioma pedido pelo cliente e respeite nicho, produto, público, objetivo, tom e CTA.
- Não invente preços, descontos, garantias, resultados, depoimentos, certificações ou benefícios não informados.
- Referências servem somente para analisar padrões. Nunca copie roteiro, falas, texto ou estrutura específica de uma referência.
- Entregue exatamente a quantidade de variações indicada no briefing, realmente diferentes entre si, cada uma com gancho para os primeiros 3 segundos, textos de tela, fala, cenas, instruções de edição e CTA.
- Entregue exatamente 4 copies, uma em cada tom: educativo, emocional, direto e comercial.
- Hashtags sem espaços, relevantes, com ou sem #.
- Produza textos prontos para usar, concisos e adequados a vídeos verticais 9:16.
Responda somente com o JSON solicitado.`;

function userPrompt(request: ReelsAiRequest): string {
  const b = request.brief;
  const references = request.references.map((reference, index) => [
    `Referência ${index + 1}: ${reference.url}`, `Perfil: ${reference.profileName}`, `Tema: ${reference.theme}`,
    `Gancho observado: ${reference.hook}`, `Estrutura observada: ${reference.structure}`, `Notas: ${reference.notes}`,
  ].join('\n')).join('\n\n');
  return [
    `Nicho: ${b.niche}`, `Produto ou serviço: ${b.product}`, `Público-alvo: ${b.audience}`,
    `Objetivo: ${b.objective}`, `Quantidade de vídeos planejados: ${b.videoCount}`, `Tom: ${b.tone}`,
    `Idioma: ${b.language}`, `CTA desejada: ${b.callToAction || 'sugerir uma adequada'}`, `Prazo: ${b.deadline || 'não informado'}`,
    references ? `\nREFERÊNCIAS PARA ANÁLISE, NUNCA PARA CÓPIA:\n${references}` : '\nNenhuma referência fornecida; crie uma abordagem original.',
  ].join('\n');
}

export async function createReelsContent(request: ReelsAiRequest): Promise<ReelsAiResult> {
  const tryFailoverChain = async (): Promise<ReelsAiResult | null> => {
    const backup = await generateChatWithFailover({
      messages: [
        { role: 'system', content: `${SYSTEM_PROMPT}\nResponda APENAS com JSON válido contendo productionPlan, strategy, variations (${request.brief.videoCount} itens) e copies (4 itens: educativo, emocional, direto, comercial).` },
        { role: 'user', content: userPrompt(request) },
      ],
      jsonMode: true,
    });
    if (backup.ok) {
      let parsed: unknown = null;
      try { parsed = JSON.parse(backup.text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { parsed = null; }
      const content = normalizeReelsContent(parsed, request.brief.videoCount);
      if (content) return { ok: true, content };
      return null;
    }
    return { ok: false, error: backup.error };
  };

  if (await shouldPreferGoogleAIStudio()) {
    const directRes = await tryFailoverChain();
    if (directRes?.ok) return directRes;
  }

  try {
    const response = await generateChatCompletion({
      model: MODEL,
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userPrompt(request) }],
      response_format: { type: 'json_schema', json_schema: { name: 'reels_production', strict: true, schema: responseSchema(request.brief.videoCount) } },
    });
    const rawContent = response.choices?.[0]?.message?.content;
    const raw = typeof rawContent === 'string' ? rawContent : '';
    let parsed: unknown = null;
    try { parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { parsed = null; }
    const content = normalizeReelsContent(parsed, request.brief.videoCount);
    if (!content) {
      console.error('[reels-ai] unexpected model output', raw.slice(0, 300));
      return { ok: false, error: 'O time não conseguiu concluir as três variações agora. Tente novamente.' };
    }
    return { ok: true, content };
  } catch (error) {
    if (error instanceof RateLimitError || error instanceof PaymentRequiredError || error instanceof GatewayError) {
      const backupRes = await tryFailoverChain();
      if (backupRes) return backupRes;
    }
    if (error instanceof RateLimitError) return { ok: false, error: 'Muitas produções ao mesmo tempo. Espere um minuto e tente de novo.' };
    if (error instanceof PaymentRequiredError) return { ok: false, error: 'Os créditos de IA acabaram nos provedores configurados. Salve sua chave do Google AI Studio em Admin → Integrações.' };
    if (error instanceof GatewayError) console.error('[reels-ai] gateway error', error.code, error.httpStatus, error.ids);
    else console.error('[reels-ai] unexpected error', error);
    return { ok: false, error: 'Não foi possível gerar o roteiro e as legendas agora. Tente de novo em instantes.' };
  }
}
