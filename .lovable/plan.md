# Pagamento confirmado e entrega de 15 fotos

## Objetivo

Aplicar as correções do anexo ao fluxo existente: selecionar 15 referências, enviar a foto, entrar na conta, pagar R$ 50,00 via Pix Mercado Pago e gerar apenas após confirmação pelo servidor. Preservar o design, as demais funcionalidades e os saldos anteriores, sem reutilizá-los para autorizar esse álbum.

## Situação conferida

- O preço base já está definido como R$ 50,00 para 15 fotos.
- O checkout e a consulta de pagamento já usam Mercado Pago e autenticação.
- As decisões de continuidade ainda consideram saldo geral e acesso administrativo.
- A geração usa reservas de IA e bloqueios locais de solicitações em andamento.
- O histórico de álbuns salva imagens e um índice por usuário no armazenamento. Esse histórico deve ser preservado, não substituído sem compatibilidade.
- Há testes de pagamento, seleção, geração e recuperação, além de scripts de validação financeira que devem ser avaliados antes de reutilização.

## Plano de execução

### 1. Conferir ambiente e compatibilidade

Verificar a referência atual, alterações concorrentes e arquivos afetados sem trocar branches. Confirmar a main existente como destino antes de integrar; se o projeto estiver conectado a outra referência, informar o bloqueio sem trocar a branch. Consultar o schema, políticas, funções e registros necessários em modo de leitura, sem expor dados pessoais. Identificar todos os caminhos que geram fotos desse álbum, incluindo confirmação por consulta e webhook, histórico e retomada.

Validar as migrações com dados fictícios em ambiente isolado antes de aplicá-las ao Lovable Cloud do projeto. Não alterar saldos reais, reprocessar pagamentos históricos nem iniciar geração paga para testar.

### 2. Persistir a sessão do álbum e suas 15 referências

Registrar uma sessão vinculada ao usuário, a exatamente 15 referências distintas e à foto enviada. Congelar a seleção associada à cobrança, impedindo que outro álbum ou outra seleção reutilize sua autorização. Preservar a seleção durante o login e confirmar sua persistência antes do pagamento.

Preparar mudanças aditivas com acesso restrito ao proprietário e escritas financeiras reservadas ao servidor. Manter imagens privadas e compatibilidade com o histórico existente. Álbuns históricos continuam acessíveis, mas não serão convertidos automaticamente em novas autorizações.

### 3. Vincular o Pix à sessão

Criar a cobrança de R$ 50,00 com preço calculado no servidor e referência à sessão. Usar uma tentativa persistida para repetir requisições após falhas de comunicação sem duplicar cobranças. Não abrir outra cobrança enquanto a anterior estiver pendente ou com resultado desconhecido.

Unificar a confirmação por consulta e webhook: consultar o Mercado Pago, verificar pagamento aprovado, BRL, R$ 50,00 e vínculo com a sessão e o usuário. Registrar a autorização uma única vez em operação transacional. Não confiar em eventos do navegador, parâmetros de retorno ou metadados sem conferir a sessão persistida. Cobranças recusadas ou pendentes não liberam fotos.

### 4. Garantir o limite e a recuperação no servidor

Exigir autorização paga em cada entrada de geração desse fluxo, inclusive para administradores e usuários com saldo anterior. Reservar atomicamente uma das 15 posições da sessão antes de solicitar a imagem, com identidade persistida de tentativa e proteção entre execuções simultâneas.

Salvar cada foto concluída individualmente e só marcar a posição como entregue após confirmar o salvamento. Em falhas, permitir repetir apenas a posição não entregue. Uma sessão com dez fotos concluídas deve retomar as cinco restantes sem pagar novamente. Bloquear a décima sexta foto e não regenerar automaticamente fotos já entregues.

Tratar interrupções entre reserva, geração, salvamento e confirmação de forma recuperável. Quando o resultado externo for incerto, não iniciar outra geração automaticamente antes da reconciliação. Manter o controle de custo de IA separado da autorização comercial de entrega, preservando saldos anteriores.

### 5. Conectar o fluxo existente sem redesenhar

Atualizar os controles atuais para usar o estado da sessão paga e suas posições pendentes, em vez do saldo geral ou privilégios administrativos. Preservar dashboard, chat, navegação e identidade visual. Restaurar progresso pelo servidor após recarregar, entrar novamente ou usar outro dispositivo.

O fluxo do anexo será Pix Mercado Pago; os demais pagamentos legítimos do app permanecem fora desta mudança. Não habilitar Stripe ou outro provedor.

### 6. Executar os testes e corrigir regressões

- Pagamento pendente, aprovado, recusado e confirmação duplicada.
- Valor, moeda, usuário, sessão ou seleção incompatíveis.
- Geração sem pagamento, com saldo anterior ou privilégio administrativo.
- Solicitações simultâneas na mesma posição e em posições diferentes, usando conexões reais ao banco isolado.
- Limite de 15 fotos e tentativa de gerar a décima sexta.
- Retomada após dez fotos, falhas de salvamento e interrupções entre etapas.
- Consulta e webhook concorrentes, tentativa de reutilizar pagamento e criação duplicada de cobrança.
- Recuperação após recarregar, novo login e outro contexto de navegador.
- Reservas e devoluções de IA, sem declarar devolução concluída antes da confirmação persistida.

Atualizar expectativas antigas somente quando contradisserem explicitamente o anexo. Executar testes focados, regressão e build completo; informar falhas anteriores e novas separadamente. Conferir a jornada no Lovable em desktop e celular sem consumir geração paga real.

### 7. Integrar e validar a publicação

Somente depois das validações, aplicar a migração compatível ao banco correto, integrar pequenas alterações à main existente e registrar o commit. A sincronização com GitHub deve ser confirmada separadamente da publicação.

Publicar conforme autorizado no anexo apenas se os testes necessários passarem. Verificar o pacote remoto, a página, os recursos essenciais e as funções de leitura em produção. Pagamento real e geração paga ficam sem execução até autorização específica; quando faltarem credenciais de teste ou outra condição necessária, relatar a pendência sem declarar o fluxo integralmente validado.

## Detalhes técnicos

- Reutilizar as funções existentes de checkout, consulta, webhook e geração; não criar um fluxo paralelo.
- Definir o schema final após consultar a estrutura real. A sessão, a cobrança e as posições de entrega terão identidades persistidas e restrições de unicidade apropriadas.
- Usar transações e bloqueios no banco para autorização, reserva e conclusão; bloqueios em memória não serão garantia de integridade.
- Aplicar schema exclusivamente pela ferramenta de migração do Lovable Cloud, com políticas por proprietário e índices correspondentes.
- Preservar os contratos dos outros produtos e o histórico existente; não fazer recargas ou reconciliações históricas em massa.

## Evidências de conclusão

Apresentar os testes executados e seus resultados, a migração validada, o commit integrado, o estado da sincronização e o resultado da publicação. Separar claramente o que passou, o que não foi exercitado e qualquer bloqueio real. Nenhuma garantia de pagamento ou entrega será baseada apenas no funcionamento visual.