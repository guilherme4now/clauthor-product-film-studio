# Brand Completo — homologação e publicação segura

## Correções integradas no código

- Publicação nativa valida direitos de hospedagem no servidor, independentemente da tela ou API REST utilizada. A oferta básica utiliza o mesmo vínculo de um site por conta por 30 dias que os modelos HTML; a oferta CRM usa o direito existente. A criação/edição do rascunho não exige hospedagem.
- A versão publicada não é substituída por edições, troca de endereço, refação ou aprimoramento por IA até a confirmação de nova publicação. As alterações dos blocos existentes são preservadas ao refazer. Imagens externas e ativos de identidade compartilhados não são uma cópia imutável de toda a biblioteca.
- Repositório Storage tem arbitragem create-only entre workers; leituras com erro não iniciam uma alteração. O índice de publicação reserva o novo endereço antes de gravar a versão, preservando o endereço antigo se a reserva falhar. Lookup retorna projeto e titular. Locks não têm expiração automática para não admitir dois escritores em caso de pausa ou timeout. Um lock abandonado após falha do worker exige revisão operacional: confirme que não há escritor ativo e copie o estado anterior antes de remover exclusivamente o arquivo de lock. Não faça remoção automática.
- SQL retorna titular do site; envio público de lead só confirma após persistência no CRM do proprietário. Integrações externas globais não recebem os dados de contato dessas páginas automaticamente. Hospedagem básica não possui CRM ou atendimento IA.
- Chat contém status da identidade, mockups e site, sem URLs privadas. Comercial avulso pode selecionar marca salva, usando o fluxo de projeto existente. UGC e site seguem o mesmo padrão.
- DNS nativo e importado compartilham verificação de TXT de propriedade e CNAME. O resultado ainda não implica roteamento, contratação, propagação universal ou certificado.

## Bloqueios de infraestrutura (executar no Lovable, não por migração editada à mão)

1. Confirmar a base real e o backup do schema e dados de Brand Launch, CRM e billing. Se houver legado em Storage, manter as referências dos projetos, arquivos e URLs durante migração para SQL, reconciliar e verificar a quantidade por titular antes de mudar a fonte de persistência. Não simplesmente ativar a tabela e abandonar os projetos anteriores.
2. Validar a versão da main e a configuração de publicação, sem projeto ou branch paralelo. Confirmar em preview e somente então publicar usando o projeto original.
3. Configurar infraestrutura multi-tenant para domínio próprio: vínculo único hostname → projeto/titular, validação de propriedade (TXT), configuração da borda e certificado TLS, DNS do cliente apontando para destino **real** fornecido pela infraestrutura, validação HTTPS e host → projeto, renovação, revogação, retirada do ar e tratamento de reembolso/expiração. Não solicitar ao cliente mudança de CNAME para um destino não provisionado.
4. Verificar a configuração do checkout de hospedagem básica em homologação; não habilitar por alteração direta de segredo. Validar retorno Pix/cartão e reembolso no servidor. Conferir contas pré-existentes, pois sites publicados antes desse ciclo não são retirados do ar automaticamente por falta de um vínculo antigo.

## Checkout Brand Completo (R$ 99) — contrato de integração indispensável

Manter a oferta de venda desativada enquanto os passos abaixo não forem implementados e homologados. O pacote não é compra de saldo ou de uma assinatura de site; inclui um projeto, 15 artes, um UGC de 8s e um comercial de 8s, naming, logo, DNA, mockups e rascunho site. Hospedagem, domínio, taxas INPI e gerações extras são separados.

Solicitar ao Lovable a persistência transacional, com acesso server-only/RLS, para:
- pedido identificado pelo UUID, titular, projeto e nome aprovado, SKU/valor fixos (9900 centavos), versão de oferta imutável, status e id único do pagamento verificado;
- intenção de checkout idempotente por pedido, sem permitir outro pedido simultâneo no mesmo projeto quando houver intenção pendente; criar recibo via Mercado Pago com referência única do pedido;
- restrição única de recibo por pedido e de pedido por recibo, validar referência, método, valor em BRL, confirmação oficial e titular com `verifyBrandCompleteReceipt`;
- autorização por item consumível do pacote, 15 posições de arte, 1 UGC e 1 comercial, vinculadas ao pedido pago. Reservas, conclusões e recuperação de falhas por posição devem ser atômicas; não creditam saldo global, não cobram novamente ao processar a mesma posição e não permitem uso noutro projeto;
- bloquear geração em pedido estornado/pendente, preservar histórico e artefatos já entregues; operações de webhook e retorno do checkout podem ocorrer juntas, sem duplo grant;
- espelhar a confirmação no painel do cliente e reabrir o pedido persistido após recarregar, login ou troca de aparelho; download por propriedade e confirmação, e entrega parcial recuperável.

Não habilitar um botão real de pagamento antes de verificar as permissões de geração e a recuperação de cada item. Não utilizar a compra de créditos genéricos como substituto.

## Checklist de homologação real (contas de teste isoladas)

- [ ] Backup e versões verificadas no Lovable, código da main publicada.
- [ ] Duas contas separadas, duas abas/workers, marcas do mesmo nome, recuperação após refresh e login.
- [ ] Editor de logo/arte/mockup: salvar versão, reabrir camadas, restaurar e exportar; verificar qualidade do arquivo real e conteúdo original preservado.
- [ ] Site: customizar blocos, refazer, editar texto com IA, preview mobile e desktop, salvar rascunho, confirmar endereço e publicação; demonstrar que edição não altera site público antes de publicar.
- [ ] Pagamento fictício aprovado, pendente, valor incorreto, outro titular, revogado, duplicado e estornado; conferir saldo/pedido e ausência de geração indevida.
- [ ] UGC e comercial: 1 geração real de 8s por tipo, com produto fictício, aprovação do roteiro, consumo autorizado, reabertura do vídeo, qualidade imagem/áudio, download e falha recuperável.
- [ ] Testar domínio de homologação pertencente ao usuário (TXT/CNAME e HTTPS realmente servido), sem alterar tráfego de clientes.
- [ ] Android e iPhone reais, desktop; sem rolagem dupla, campos acessíveis, navegação e persistência; revisar checkout e retorno sem cobrança real não autorizada.

Os testes unitários/integrações simuladas não substituem estes testes operacionais.
