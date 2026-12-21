# Piloto de texto — ClAuthor Principal

Somente `demo@clauthor.com` com e-mail confirmado; não é permissão de administrador. O botão **Agente (teste)** no chat preenche `/agente`. Texto explícito de até 2.000 caracteres; não encaminha anexos, histórico, tokens Supabase nem perfil. Nenhuma alteração de pagamentos, saldo ou banco do ClAuthor. Não habilita pesquisa na web, execução de código, navegação ou outros agentes.

## Pré-requisitos (antes de habilitar)

1. Na VPS, validar `POST /api/agents/clauthor-orchestrator/generate` com `messages`, `maxSteps: 1` e `modelSettings: { maxOutputTokens: 800, maxRetries: 0 }`, retorno JSON com `text`. Garantir limites também no próprio agente, sem ferramentas, memória compartilhada ou ações externas. Confirmar geração real em português via OpenRouter.
2. Criar uma credencial de serviço dedicada, com permissão apenas para essa geração, sem acesso administrativo. Verificar que o endpoint público sem credencial retorna 401/403, que a porta 4111 não permite contornar o proxy e que o HTTPS é válido. Não usar a chave OpenRouter ou a senha do administrador como credencial de integração.
3. Configurar limite de gastos rígido na chave OpenRouter dedicada ao piloto e monitorar uso. O limite de dez tentativas por dia e uma em andamento no código é **local à instância**, não um limite distribuído/durável. Não habilitar se não houver limite efetivo no provedor/VPS. Os testes do piloto não movimentam o saldo ClAuthor.
4. Nos Secrets do ambiente de validação do Lovable, configurar `MASTRA_PILOT_AUTHORIZATION` com o header de serviço completo (`Bearer …` ou `Basic …`), ou reutilizar o secret dedicado `CLAUTHOR_SERVICE_TOKEN` (32+ caracteres alfanuméricos, exatamente o mesmo que na VPS). O header explícito tem precedência. Somente depois configurar `MASTRA_PILOT_ENABLED=true`. Não compartilhar valores em chat, código ou cliente. Publicar apenas no ambiente autorizado; manter main e produção intactas.
5. Testar no demo: `/agente Crie um plano de marketing em cinco etapas`. Testar com conta comum, sessão ausente e e-mail não confirmado; o agente deve bloquear. Validar versão desktop e mobile, falhas de upstream e desligamento. Desligar com `MASTRA_PILOT_ENABLED=false`.

O piloto não substitui a arquitetura de execução multiusuário nem comprova o funcionamento da VPS. Antes de clientes reais: orçamento/concorrência distribuídos e duráveis, isolamento por usuário, auditoria, integração idempotente de créditos e testes ponta a ponta.
