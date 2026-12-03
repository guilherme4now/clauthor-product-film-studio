import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
} from '@lovable.dev/ai-gateway';
import { generateChatWithFailover, shouldPreferGoogleAIStudio } from '@/lib/ai/ai-failover.server';

import {
  MAX_HASHTAGS,
  normalizeAlbumConcept,
  type AlbumConceptRequest,
  type AlbumConceptResult,
} from './album-concept';

const MODEL = 'google/gemini-3.8-flash';

function conceptSchema(pieceCount: number) {
  const str = { type: 'string' };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['conceptName', 'bigIdea', 'tone', 'visualDirection', 'headline', 'tagline', 'callToAction', 'hashtags', 'pieces'],
    properties: {
      conceptName: str,
      bigIdea: str,
      tone: str,
      visualDirection: str,
      headline: str,
      tagline: str,
      callToAction: str,
      hashtags: { type: 'array', items: str, maxItems: MAX_HASHTAGS },
      pieces: {
        type: 'array',
        minItems: pieceCount,
        maxItems: pieceCount,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['title', 'caption'],
          properties: { title: str, caption: str },
        },
      },
    },
  };
}

const SYSTEM_PROMPT = `Você é o diretor de criação de uma equipe de agentes de marketing da Clauthor.
Crie a proposta de conceito de um álbum de imagens para redes sociais, em português do Brasil.
Regras:
- Use o objetivo, o público e o produto informados pelo cliente; não invente preços, descontos, prazos, prêmios ou dados que ele não deu.
- Textos curtos, persuasivos e prontos para publicar. Legendas com no máximo 300 caracteres, títulos com no máximo 60.
- Cada peça do álbum é uma imagem diferente: varie cena, ângulo e mensagem entre as peças, mantendo o mesmo conceito.
- Quando houver crianças, mantenha tudo familiar, seguro e respeitoso.
- Hashtags sem espaços, relevantes para o público.
Responda somente com o JSON pedido.`;

function userPrompt(req: AlbumConceptRequest): string {
  const c = req.context;
  const lines = [
    `Objetivo da campanha: ${req.objective}`,
    `Público: ${req.audience}`,
    `Produto: ${req.product}`,
    `Quantidade de peças (imagens) no álbum: ${req.pieceCount}`,
    c.campaignType ? `Tipo de campanha: ${c.campaignType}` : '',
    c.action ? `Ação escolhida: ${c.action}` : '',
    c.theme ? `Tema visual: ${c.theme}` : '',
    c.style ? `Estilo: ${c.style}` : '',
    c.instruction ? `Pedido extra do cliente: ${c.instruction}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

export async function createAlbumConcept(req: AlbumConceptRequest): Promise<AlbumConceptResult> {
  const tryFailoverChain = async (): Promise<AlbumConceptResult | null> => {
    const backup = await generateChatWithFailover({
      messages: [
        {
          role: 'system',
          content: `${SYSTEM_PROMPT}\nResponda APENAS com JSON válido contendo conceptName, bigIdea, tone, visualDirection, headline, tagline, callToAction, hashtags e pieces (${req.pieceCount} itens com title e caption).`,
        },
        { role: 'user', content: userPrompt(req) },
      ],
      jsonMode: true,
    });
    if (backup.ok) {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(backup.text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
      } catch {
        parsed = null;
      }
      const concept = normalizeAlbumConcept(parsed, req.pieceCount);
      if (concept) return { ok: true, concept };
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
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt(req) },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'album_concept', strict: true, schema: conceptSchema(req.pieceCount) },
      },
    });

    const content = response.choices?.[0]?.message?.content;
    const raw = typeof content === 'string' ? content : '';
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch {
      parsed = null;
    }
    const concept = normalizeAlbumConcept(parsed, req.pieceCount);
    if (!concept) {
      console.error('[album-concept] unexpected model output', raw.slice(0, 300));
      return { ok: false, error: 'Os agentes não conseguiram montar a proposta agora. Tente de novo.' };
    }
    return { ok: true, concept };
  } catch (error) {
    if (error instanceof RateLimitError || error instanceof PaymentRequiredError || error instanceof GatewayError) {
      const backupRes = await tryFailoverChain();
      if (backupRes) return backupRes;
    }
    if (error instanceof RateLimitError) {
      return { ok: false, error: 'Muitas propostas ao mesmo tempo. Espere um minuto e tente de novo.' };
    }
    if (error instanceof PaymentRequiredError) {
      console.error('[album-concept] AI credits exhausted', error.ids);
      return { ok: false, error: 'Os créditos de IA acabaram nos provedores configurados. Salve sua chave do Google AI Studio em Admin → Integrações.' };
    }
    if (error instanceof GatewayError) {
      console.error('[album-concept] gateway error', error.code, error.httpStatus, error.ids);
    } else {
      console.error('[album-concept] unexpected error', error);
    }
    return { ok: false, error: 'Não foi possível gerar a proposta agora. Tente de novo em instantes.' };
  }
}
