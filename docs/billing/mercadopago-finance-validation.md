# Validação antes de publicar
- Executar `node --test docs/billing/mercadopago-finance-checks.mjs` (Node 22+ com suporte a TypeScript; testado em Node 24).
- Compilar a aplicação completa no preview isolado.
- Com credenciais de teste, comparar um Pix aprovado, cartão aprovado/pendente, cobrança recorrente e estorno com o painel Mercado Pago. Conferir valor bruto, líquido, tarifas, data de liberação e transações ausentes.
- Confirmar que a área Minha Conta mostra situação da assinatura, periodicidade e próxima cobrança do provedor, sem liberar créditos por autorização.
- Conferir permissão de administrador e propriedade da assinatura. A conciliação é leitura somente, limitada a 250 resultados em 30 dias; valores sem ID local não integram totais. Consulta incompleta não prova ausência de transações.
- Verificar compras e gerações já funcionais. Não executar cobrança real, reprocessar histórico ou alterar saldos para testar.
- A gestão/cancelamento de assinatura Mercado Pago pelo Clauthor e conciliação histórica automática/relatórios de liquidação bancária não fazem parte deste patch.
