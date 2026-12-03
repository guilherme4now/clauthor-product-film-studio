import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
} from '@lovable.dev/ai-gateway';
import type { GeneralChatRequest, GeneralChatResult } from './general-assistant';

const MODELS = ['google/gemini-3-flash-preview', 'google/gemini-2.5-flash'] as const;

function detectDeliverableCategory(message: string): string {
  const lower = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/\b(proposta|orcamento|cotacao|comercial)\b/.test(lower)) return 'proposta';
  if (/\b(apresentacao|pitch|deck|slides?)\b/.test(lower)) return 'apresentacao';
  if (/\b(contrato|termo|politica|clausula)\b/.test(lower)) return 'documento';
  if (/\b(email|e-mail|mensagem|whatsapp|follow-?up)\b/.test(lower)) return 'mensagem';
  if (/\b(plano|estrategia|cronograma|lancamento|campanha)\b/.test(lower)) return 'estrategia';
  return 'geral';
}

function buildSystemPrompt(req: GeneralChatRequest): string {
  const brandLines = [
    req.brandContext?.brandName ? `Marca do usuário: ${req.brandContext.brandName}` : '',
    req.brandContext?.instagramHandle ? `Assinatura/Instagram: ${req.brandContext.instagramHandle}` : '',
    req.brandContext?.defaultCta ? `CTA padrão: ${req.brandContext.defaultCta}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'Você é o Clauthor — assistente executivo e criativo de nível mundial (estilo ChatGPT + Manus).',
    'Responda sempre no idioma do usuário (padrão: português do Brasil), com clareza cirúrgica, profundidade real e entrega pronta para uso imediato.',
    '',
    'DIRETRIZES DE FORMATAÇÃO (OBRIGATÓRIAS):',
    '- Use `### Título da Seção` para organizar entregas estruturadas.',
    '- Use listas numeradas (`1.`, `2.`, `3.`) para passos, cronogramas e ações.',
    '- Use listas com hífen (`- `) para tópicos e entregáveis.',
    '- Use tabelas Markdown (`| Etapa | Entrega | Prazo |`) sempre que comparar valores, planos, cronogramas ou métricas.',
    '- Use `---` entre slides de apresentações ou grandes blocos de uma proposta.',
    '- Use `> Destaque` para resumos executivos, recomendações estratégicas ou observações importantes.',
    '- Use **negrito** para enfatizar pontos-chave e ``código`` para métricas, prazos ou variáveis.',
    '',
    'PADRÕES DE ENTREGA:',
    '- Se o usuário pedir uma **Proposta Comercial**: entregue uma proposta completa e pronta para enviar (Resumo Executivo, Diagnóstico/Objetivo, Escopo e Entregáveis, Cronograma em tabela, Opções de Investimento em tabela, Condições/Garantia e Próximos Passos).',
    '- Se o usuário pedir uma **Apresentação / Pitch Deck**: entregue slide por slide (`### Slide 01 — ...` até o fechamento), separados por `---`, com Título, Pontos-chave do slide, Direção visual sugerida e Fala do apresentador.',
    '- Se o usuário pedir **E-mail, Roteiro, Copy, Plano de Marketing, Análise, Checklist ou qualquer outra tarefa**: entregue a versão final completa, não apenas um esqueleto genérico.',
    '- Nunca diga que não consegue ajudar com propostas, apresentações, textos ou estratégias — entregue o melhor material possível já na primeira resposta e ofereça 2 ajustes rápidos ao final se o usuário quiser personalizar.',
    '- Se o usuário também puder usar um estúdio visual da plataforma (ex.: criar fotos de produto no Álbum, Reels 9:16 ou Vídeo Publicitário), mencione em no máximo 1 linha discreta ao final apenas se fizer sentido real.',
    brandLines ? `\nCONTEXTO DA MARCA DO CLIENTE:\n${brandLines}` : '',
    req.attachmentNames?.length
      ? `\nARQUIVOS ANEXADOS NESTA CONVERSA:\n${req.attachmentNames.map((n) => `- ${n}`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function runGeneralChatAssistantServer(
  req: GeneralChatRequest,
): Promise<GeneralChatResult> {
  const category = detectDeliverableCategory(req.message);
  const systemPrompt = buildSystemPrompt(req);

  const historyMessages = (req.history ?? [])
    .slice(-10)
    .filter((item) => item.text.trim().length > 0)
    .map((item) => ({
      role: item.role as 'user' | 'assistant',
      content: item.text.slice(0, 3500),
    }));

  // Avoid duplicating the current user message if already present at the tail of history
  const lastHist = historyMessages[historyMessages.length - 1];
  const needsAppendCurrent =
    !lastHist || lastHist.role !== 'user' || lastHist.content.trim() !== req.message.trim();

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...historyMessages,
    ...(needsAppendCurrent ? [{ role: 'user' as const, content: req.message }] : []),
  ];

  let lastErr = '';

  for (const model of MODELS) {
    try {
      const res = await generateChatCompletion({
        model,
        messages,
      });

      const content = res.choices?.[0]?.message?.content;
      const reply = typeof content === 'string' ? content.trim() : '';
      if (reply) {
        return { ok: true, reply, category };
      }
      lastErr = `${model}: resposta vazia`;
    } catch (error) {
      if (error instanceof RateLimitError) {
        return {
          ok: false,
          error: 'Muitas solicitações ao mesmo tempo. Aguarde alguns segundos e tente novamente.',
        };
      }
      if (error instanceof PaymentRequiredError) {
        return {
          ok: false,
          error:
            'Os créditos de IA do Lovable AI Gateway acabaram neste workspace. Recarregue o saldo de AI/Cloud no painel do Lovable para continuar.',
        };
      }
      if (error instanceof GatewayError) {
        console.error('[general-assistant]', model, error.code, error.httpStatus, error.ids);
        lastErr = error.message;
      } else {
        console.error('[general-assistant]', model, error);
        lastErr = error instanceof Error ? error.message : 'erro inesperado';
      }
    }
  }

  return {
    ok: false,
    error: `Não foi possível gerar a resposta agora (${lastErr || 'tente novamente'}).`,
  };
}
