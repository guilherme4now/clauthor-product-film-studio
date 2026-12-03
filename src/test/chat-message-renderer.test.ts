import { describe, expect, it } from 'vitest';
import { parseMessageBlocks } from '@/components/space/chat-message-renderer';
import { generalChatRequestSchema } from '@/lib/chat/general-assistant';

describe('ChatMessageBody parser & universal assistant schema', () => {
  it('interpreta propostas e apresentações com títulos, tabelas, callouts, divisores e passos numerados', () => {
    const sample = [
      'Passo 2 de 3 · Proposta comercial estruturada com sucesso.',
      '### Proposta Comercial — Estúdio Clauthor',
      '> Recomendação executiva: iniciar pelo pacote trimestral.',
      '| Etapa | Entrega | Prazo |',
      '| --- | --- | --- |',
      '| 01 | Diagnóstico | 3 dias |',
      '| 02 | Produção | 7 dias |',
      '---',
      '### Próximos Passos',
      '1. Aprovar o escopo acima.',
      '2. Enviar o logo da marca.',
      '- Suporte dedicado incluído',
    ].join('\n');

    const blocks = parseMessageBlocks(sample);
    expect(blocks.map((b) => b.type)).toEqual([
      'status',
      'heading',
      'callout',
      'table',
      'divider',
      'heading',
      'steps',
      'bullets',
    ]);

    const table = blocks.find((b) => b.type === 'table');
    expect(table?.type === 'table' && table.headers).toEqual(['Etapa', 'Entrega', 'Prazo']);
    expect(table?.type === 'table' && table.rows).toHaveLength(2);
  });

  it('valida payload do assistente geral no chat com histórico e contexto da marca', () => {
    const parsed = generalChatRequestSchema.parse({
      message: 'Crie uma apresentação de 6 slides para lançar meu produto',
      history: [{ role: 'user', text: 'Oi' }],
      brandContext: { brandName: 'Studio Aura', instagramHandle: '@studioaura' },
    });
    expect(parsed.message).toContain('apresentação');
    expect(parsed.brandContext?.brandName).toBe('Studio Aura');
  });
});
