# Verificação do álbum

Regra: depois da prévia gratuita, a pessoa precisa encontrar e conseguir abrir o pagamento, sem tentar gerar outra prévia com saldo zerado. A foto do cliente, não a pessoa do cenário, é a referência de identidade.

## Lugares verificados
- Site / Estúdio (`studio-hero.tsx`, `studio-creator.tsx`): lidos. Encaminham foto, álbum e categoria ao painel; o processamento usa o mesmo fluxo corrigido.
- Painel / Estúdio (`seasonal-studio-panel.tsx`): lidos os botões de geração, geração individual, comando do chat, envio com ação pendente, retomada Express e confirmação de pagamento. Todos os caminhos em lote usam a decisão comum antes de iniciar a geração. A confirmação continua sujeita à autorização no servidor.
- Checkout (`post-album-offer-modal.tsx`): lido e aberto/fechado com uma conta de teste comum em 390×844, 375×667 e 1280×1800. Agora está fora das camadas do chat. Não foi criada cobrança real nem testado um pagamento bancário.
- Geração (`scene-swap.functions.ts`): lida; valida foto e saldo no servidor, retorna prévia protegida para conta sem liberação. Adaptador de direção corrigido e testado para não apontar cabelo/expressão ao modelo do cenário.
- Imagens por cena (`album-image.ts`): lido; usa a foto enviada e a regra biométrica compartilhada. Não tem checkout independente.
- Confirmação (`pix-album.functions.ts`, `mercadopago-credit.server.ts`): lidos os caminhos de criação/consulta/confirmação. Nenhum registro pago, saldo real, configuração ou permissão foi alterado. A criação do QR depende da resposta do Mercado Pago e não foi exercitada por criar uma cobrança real.
- Tour público (`studio-tour.tsx`): lido, não alterado. Tour do painel separado, quatro etapas verificadas nos três tamanhos de tela, com alvos internos e controles dentro da tela.

## Conta informada
A conta foi encontrada com domínio gmail.com. Tem plano essential, sem assinatura ativa e 50.000 de 50.000 tokens consumidos; não há evento de pagamento de álbum confirmado. Nenhum saldo foi modificado.

## Limites da verificação
Os testes verificam a decisão de abrir o checkout, não uma transação real. A identidade visual da nova prévia precisa ser conferida pelo cliente com sua foto; não há garantia de semelhança perfeita. Alterações do aplicativo ainda precisam ser publicadas para chegar ao domínio público.