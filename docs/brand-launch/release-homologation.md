# Homologação comercial do Brand — 28/12/2026

## Escopo deste candidato

- O plano existente Site + CRM (site-publish-49) exige, no backend compartilhado entre painel e API pública, evidência de pagamento Mercado Pago aprovado, do titular, do SKU correto e com evento de concessão no journal, além do add-on ativo. Ausência de confirmação bloqueia publicação. Inconsistência orienta conferência, não novo pagamento.
- Reutiliza modal de publicação existente; consulta acesso antes do checkout, exige confirmação no servidor e preserva prévia local no editor. A prévia local não publica uma URL pública.
- As regras de um plano mensal (vencimento, renovação, estornos tardios e política para sites legados) precisam ser homologadas antes de integração. Não despublica automaticamente sites atuais e não ativa roteamento DNS/SSL. Antes de publicar, conciliar clientes pagos legados com o journal e fazer backup; não migrar ou debitar contas sem autorização.
- Não confundir site-publish-49 com site-hosting-10 nem Brand Completo de R$ 89,90. Nenhum novo produto é vendido nesta alteração.

## Brand Completo: próximo bloqueio

O SKU brand-complete-v1 está em homologação. Manter venda desativada até que o Lovable provisionar armazenamento transacional owner-scoped e a integração passar nos testes isolados. Propor ao Lovable:

1. Criar pedidos com UUID, owner_id, project_id, name_id, offer_id, preço congelado em centavos, 15 posições, external_reference exclusiva e identificador de pagamento único. RLS por titular, escrita de estados financeiros somente via servidor protegido.
2. Confirmar via Mercado Pago (Pix/Checkout Pro) no servidor; conferir ID, titular, valor, moeda, status, estorno e referência usando verifyBrandCompleteReceipt. Webhook e retorno devem convergir na mesma transação idempotente; nunca conceder saldo genérico.
3. Criar direito durável por pedido/projeto, exatamente 15 posições, reservas e tentativas identificadas. Confirmar resultado só após persistir a arte; falha libera reserva; retry mantém posição e referência; 16ª arte exige nova compra explicitamente autorizada.
4. Reutilizar a campanha social e o exportador existentes, com vínculo ao pedido e checagem server-side de cada ativo; ZIP só com as 15 artes aprovadas. Não expor originais privados em prévia.
5. Testar duplicatas, concorrência, pagamento pendente, estorno, usuário alheio, falha da IA, retorno após recarregar, retomada sem nova cobrança e exportação.

## Candidato transacional testável (sem ativação)

- `brand-complete-commerce.proposal.sql`: proposta de sete RPCs exclusivos do servidor, com RLS e sem alteração de tabelas existentes. O Lovable deve revisar e aplicar somente em ambiente de homologação após confirmar tipos/identidade de projetos e política de exclusão. As tabelas não são migrações ativas.
- `brand-complete-commerce.local-test.mjs`: cluster PostgreSQL temporário, dados e recibos fictícios, sem rede Mercado Pago. Testa concorrência de criação, intenção de checkout, pagamento, reservas, 15ª/16ª posição e revogação.
- `src/lib/billing/brand-complete-checkout.ts`: contrato puro que exige a concessão atômica de abertura, os termos do pedido e escopo correto para montar o payload exclusivo. A venda continua bloqueada; não chama provedor nem substitui os fluxos existentes.
- Para retomar Pix/Checkout Pro, consultar o identificador persistido do provedor; se a solicitação ficou ambígua, reconciliar a mesma intenção antes de repetir. Não liberar novo checkout com outra forma enquanto existir uma intenção.
- Antes de ligar endpoints: conferir titular e nome aprovado via BrandRepository; obter recibos diretamente de Mercado Pago pelo serviço existente; associar assinatura/refund ao pedido e invocar o RPC em todas as notificações; confirmar ownership e persistência de cada arte antes de finalizar posição; usar a lista autorizada para assinar URLs privadas e montar ZIP. Tratar estorno antes de liberar originais. Reconciliação de chamadas de IA incertas é obrigatória: não há expiração automática de tentativa. O preço cobre um projeto; alteração do nome e novo pagamento após revogação exigem processo explícito, não silencioso.

## Gate de lançamento (sem dados reais)

- Build e suíte do PR precisam passar. A última execução em main tinha um timeout na galeria de sites; a asserção foi otimizada sem retirar os 17 IDs do teste.
- Homologar o sandbox de pagamento, UI desktop/mobile e API (não pago, pago, outro usuário, produto errado, estorno, evento faltante e indisponibilidade).
- Confirmar as tabelas efetivamente aplicadas em produção, backup e plano de migração dos projetos JSON existentes; não alterar supabase/migrations manualmente. Persistir também chaves de API, webhooks, base INPI e controles de concorrência.
- Testar o gateway de IA e o INPI com credenciais autorizadas de homologação, domínio e SSL, exportação das quinze artes, geração com falhas e isolamento dos projetos.
- Só integrar após revisão dos resultados e da compatibilidade com assinantes e sites anteriores. Nenhuma venda real, geração paga ou dado de produção deve ser usado sem autorização específica.
