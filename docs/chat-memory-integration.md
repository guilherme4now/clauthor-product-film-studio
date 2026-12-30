# Chat central — integração de memória (fase 1)

## Escopo

- O chat principal pode selecionar uma marca já aprovada no Brand Studio. Ao abrir uma marca no estúdio, o contexto também é emitido para o chat. Selecionar uma marca não inicia geração nem cobrança.
- Pedidos de criação compatíveis vindos do chat carregam o projeto selecionado antes de abrir a ferramenta; se a recuperação falhar, o comando não é executado em outra marca.
- O assistente recebe dados do DNA e a disponibilidade dos arquivos somente após validar o proprietário no servidor. A identidade global do Reels não é utilizada implicitamente como se fosse de qualquer marca.
- A Biblioteca de Conhecimento tem vínculo explícito com o projeto do Brand Studio no formulário de marca. Documentos e produtos associados à ficha vinculada são elegíveis ao contexto. Não há vínculo por similaridade de nome.
- A busca do chat usa escopo estrito e busca lexical (sem custo adicional de embeddings); documentos fora do escopo ou com permissões sem autorização são excluídos. Documentos sem marca/projeto são tratados como conhecimento geral da conta.
- O comercial vinculado a uma marca usa o produto salvo e os dados de direção visual, público e posicionamento do DNA. Aprovação, créditos e parâmetros de vídeo existentes não foram alterados.
- As conversas arquivadas passam a sincronizar revisões imutáveis no bucket privado existente, em `<owner>/chat-archive/v1/`. A cópia local é mantida; o histórico tenta migrar as conversas locais na abertura. A lista recupera até 50 revisões recentes (até 40 mensagens por conversa). A conversa ativa ainda mantém o snapshot compacto anterior de até 12 mensagens na metadata do Supabase.
- A conversa ativa local é vinculada ao proprietário autenticado. Dados legados sem proprietário só são associados automaticamente caso haja mensagens correspondentes na nuvem; a troca de conta não deve carregar mensagens de outra conta. Os rascunhos de álbum e as regras do checkout seguem seus fluxos anteriores.

## Homologação necessária

1. Em duas contas de teste, criar marcas diferentes e documentos com dados facilmente distinguíveis; vincular cada ficha na Biblioteca ao projeto correspondente.
2. Selecionar cada marca no chat, fazer perguntas sobre público e documentos, abrir posts, site, UGC e comercial; confirmar que a troca não reutiliza os dados da empresa anterior e não inicia geração.
3. Abrir conversas, arquivar, trocar de dispositivo, conferir o histórico e retomar uma conversa; simular falha da rede e verificar a cópia local e o estado de erro.
4. Verificar a interface desktop e mobile e o ambiente Supabase/Lovable efetivamente publicado.
5. As permissões e o bucket devem ser validados em homologação com dados fictícios; nenhum schema gerenciado pelo Lovable foi modificado.

## Fases pendentes

Histórico ativo integral na nuvem, contexto universal em Reels/agentes/CRM/WhatsApp/financeiro, persistência do CRM sem fallback em memória e checkout do Brand completo e comercial precisam de fases dedicadas. Os pagamentos continuam em homologação. Nunca habilitar a compra ou consumir uma geração real apenas para testar sem autorização específica.
