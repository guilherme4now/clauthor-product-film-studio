# Gate de homologação — vídeo publicitário

**Não publicar esta branch antes de completar a etapa de banco no Lovable e homologar em dados fictícios.** A função existente `billing_apply_delta` ainda não aceita os eventos comerciais. O código falha fechado: se a reserva não for confirmada, não envia renderização paga. Nenhuma migração gerenciada foi alterada.

Solicitar ao Lovable, após backup/revisão da função atual, extensão compatível da RPC existente:
- `ad_video_credit_debit`: aceita somente débito de vídeo negativo com tokens=0 e identificador `ad:` + 64 caracteres hexadecimais; manter o lock da linha, identidade do proprietário, saldo suficiente, ledger e retorno `verified` da implementação atual.
- `ad_video_credit_refund`: somente crédito positivo matching do débito comercial registrado, mesmo usuário, mesma chave e valor inverso, tokens=0. Repetições devolvem o resultado verificado, jamais o saldo duas vezes. Rejeitar débito inexistente, proprietário ou valor diferente; manter acesso service_role e transação atômica.
- Não alterar semântica dos eventos de álbum, planos, Pix, Stripe ou assinaturas.
- O projeto mantém o identificador da tentativa anterior; uma reserva duplicada não envia novo job. Falha de resposta durante submissão exige reconciliação humana; não estornar nem reenviar automaticamente. Jobs legados sem ledger comercial precisam de reconciliação manual, nunca de replay.
- Antes de ativar: testar concorrência com 2 workers, reserva insuficiente, timeout ambíguo após commit, rejeição definitiva, estorno repetido, usuário/valor divergentes, falha de storage, saldo e auditoria. Restaurar backup/reverter código se necessário.

Ainda pendente: ledger do job e reconciliação operacional durável para todo o ciclo, verificação do ambiente publicado e geração real autorizada. Checkout dos R$ 99 e R$ 30 continua bloqueado; requer pedido persistente, confirmação do provedor, entitlement e teste de entrega. Não testar com saldo real.
