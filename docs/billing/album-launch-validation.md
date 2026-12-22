# Lançamento controlado: álbum avulso R$ 50 / 15 imagens

## Status e escopo
- Oferta padrão: R$ 50, 15 postagens, 50.000 tokens por foto, 750.000 tokens por pagamento aprovado; o catálogo administrativo pode alterar a oferta. Conferir o catálogo efetivo.
- Pagamento avulso não é assinatura. Cada nova compra confirmada concede créditos uma única vez; não reprocessar pagamentos históricos.
- Esta revisão mostra todas as coleções publicadas por padrão no Estúdio e no seletor de álbuns do workspace; filtros explícitos e busca genérica continuam separados.
- Contas com compra de álbum comprovada no journal e sem outros direitos conhecidos passam a ter navegação restrita e bloqueio nos módulos server-side auditados (chat, times, marca, geração de posts de marca, CRM/ERP, vídeo, Reels, integrações, biblioteca, propostas). A conta e o álbum permanecem acessíveis; não é uma autorização global de todas as tabelas RLS.
- Direitos de produtos/planos adquiridos separadamente e administradores são preservados. Registros históricos sem prova nova precisam de classificação individual, não de atualização automática.
- Inicialização de perfil não sobrescreve saldo ou cria tokens de prévia já na criação. A reserva atômica existente concede a prévia quando solicitada.

## Bloqueios antes de produção
1. Verificar no Lovable/Supabase que o script atomic-billing.deploy.sql já foi aplicado, funções/tabelas existem com RLS e privilégios corretos e BILLING_CREDIT_CUTOVER_AT está configurado para o rollout efetivo. Confirmar o build e a versão publicada.
2. Uma conta provisionada por gatilho de signup ou uma tentativa de prévia falha pode já ter 50.000 tokens grátis não consumidos. O saldo atual é compartilhado por produto, e uma recarga aumenta tokens_limit. Não há prova de que a 16ª foto paga esteja bloqueada nesse caso. Implementar no Lovable, sem apagar saldos, direitos pagos de álbum separados de prévia e de outros produtos; reservar/consumir/estornar de forma transacional; só a confirmação exata do recibo dá +15 direitos de foto. Não inferir saldo pago de tokens_limit. Não alterar migrations geradas neste PR.
3. Validar RLS/acesso direto de todos os caminhos que não passam pelos handlers (CRUD do cliente Supabase, rotas independentes, funções públicas e integrações), incluindo dados de outros usuários. Compra avulsa não libera nenhum módulo além de álbum e serviços de conta/financeiro/suporte.
4. Testar catálogo publicado em /estudio, /estudio?colecao=natal e /space; todos os álbuns com cenas e flags autorizadas aparecem; rascunhos continuam invisíveis; confirmar imagens/URLs. Não publicar automaticamente álbuns vazios.
5. PR #19: compilar e testar a conciliação com Mercado Pago antes de integrar. Não tratar pagamento bem-sucedido isolado como auditoria financeira completa.

## Aceitação — conta de teste isolada (sem cobrança real)
- Cadastro novo: zero direitos de foto pagos; pode obter apenas uma prévia com marca d'água. Testar também conta sem gerar prévia e prévia que falha.
- Pix e cartão: pendente/recusado libera 0. Confirmado R$ 50 => exatamente 15 fotos pagas, mesmo sem prévia. Webhook duplicado + consulta simultânea => 15, não 30.
- Gerar 14 imagens; saldo 1. Duas solicitações simultâneas para a última foto => apenas uma conclusão debitada. A 16ª é bloqueada no servidor antes de chamar IA. Falha não consome crédito; nova tentativa após estorno funciona.
- Com saldo zero, histórico, downloads, renovações de sessão, suporte e comprovante continuam acessíveis; nenhum outro software executa. Checkout de R$ 50 aparece e não um pacote genérico de tokens. Segunda compra aprovada => 15 adicionais; nunca assinatura automática.
- Reabrir no celular após fechar a página; álbum, upload, fotos prontas, seleção, saldo e ponto do fluxo são preservados.
- Testar os módulos bloqueados pela interface, URLs diretas e funções/CRUD com sessão album-only; verificar também usuário com plano independente, administrador e usuário antigo, sem modificar seus dados.
- Após todas as verificações, integrar e publicar; não publicar se houver débito duplicado, geração 16 sem pagamento, falha de download, abertura de módulos, perda da sessão ou divergência de recibo.
