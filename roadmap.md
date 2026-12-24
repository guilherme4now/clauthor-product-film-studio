# Roadmap

- [x] Álbum pago: sessão de 15 referências, Pix R$ 50 e posições de entrega atômicas validados em 20 cenários PostgreSQL isolados; migração aditiva aplicada, sem alterar saldos ou pagamentos históricos.
- [x] Álbum pago: checkout, consulta, webhook e entradas de geração ligados à sessão; 55 testes focados passaram, incluindo bloqueios, salvamento por foto, recuperação e testes do painel. Seleção e envio da foto conferidos no desktop e celular.
- [ ] Álbum pago: publicação bloqueada. Build completo passou; a regressão completa inicial teve 413 testes aprovados, 11 falhas e 2 suítes com erro de importação. As 2 suítes do álbum foram corrigidas e passaram no teste focado; as 11 falhas também apareceram na cópia anterior. Falta nova regressão completa após ajustes, teste Pix ponta a ponta com autorização/ambiente de teste, recuperação de resultado de IA perdido antes de salvar e confirmação da sincronização GitHub. Não publicar até validar.

- [ ] Integrar PR #16 (`guilherme4now/clauthor-product-film-studio`, head `05454567ede5566305e97ce177f4d7e0e80ae426`) sem substituir atualizações da main — acesso confirmado; aguarda ambiente isolado de teste.
- [x] Executar testes puros do PR em cópia temporária: 22 testes passaram (billing-confirmation: 3, natal-credit-sync: 6, mp-store-catalog: 6, album-primary-action: 7). Não comprova concorrência SQL, reservas ou estornos reais.
- [ ] Validar e aplicar `docs/billing/atomic-billing.deploy.sql` primeiro em teste; executar concorrência, pagamentos, reservas e estornos; somente depois integrar e publicar. Não alterar saldos existentes nem reprocessar pagamentos históricos. SQL inspecionado, não aplicado; inclui BEGIN/COMMIT, incompatíveis com o contrato da ferramenta de migração sem ajuste explícito do arquivo de origem.

- [x] Painel: mensagens, atalhos e campo de escrita em uma única área central contínua, sem moldura duplicada nem overflow; Agentes à esquerda e Live Action à direita (envio real verificado no desktop/mobile)

- [x] Site: fundo preto apenas em volta da imagem do time na home (painel permanece como está) — desktop/mobile verificados, seta contida no cartão
- [x] Redesign premium do painel: ambiente único de chat, cinco agentes visíveis sem rolagem aparente, Live Action discreta, composer maior e foco neutro sem contorno vermelho (desktop/mobile verificados)
- [x] Reels no chat: pedido reconhece quantidade/dualidade, uploads em etapas, logo + assinatura, quatro modelos, IA com a quantidade pedida, edição por versão, aprovação em lote e exportação; cinco Reels reais testados e salvos, desktop/mobile; cartão Soluções preto

- [x] Compact the landing Solutions block with smaller text and the second uploaded image layered above it; restore Agents / Live Action beside the persistent workspace chat (desktop/mobile verified)
- [x] Redesign the signed-in workspace as one wide Manus/Grok-style chat, remove side panels and nested clipping, and put product image upload first in Influencer IA (real upload and next step verified on desktop/mobile)
- [x] Unified workspace chat: every submitted message appears in the thread; Reels / Influencer / team catalog open as in-chat cards; Reels approval verified in-chat on desktop, mobile and the user's 1066×639 viewport
- [x] Workspace home: enlarged the ChatGPT-style composer, kept Agents left / chat center / Live Action right on one desktop row, and removed recent conversations (desktop/mobile verified with a temporary account).
- [x] Replace live-action image on site and workspace, show WhatsApp as coming soon beside agents, simplify sidebar agent icon, and contain chat scrolling (desktop/mobile verified with a temporary account).

- [x] Prova de conceito controlada do Sherlock 0.16.2: serviço isolado, tela somente para admin, consulta real ao GitHub e diagnóstico completo sem secrets (desktop, celular e falha técnica testados)
- [ ] Sherlock PoC no site publicado — publicar o runner Python no Railway, configurar URL HTTPS e segredo compartilhado, republicar e testar no domínio

- [x] Time de Produção de Reels IA — primeira versão integrada: equipe, dashboard, uploads, templates, Brand Kit, dualidade, textos com IA, pipeline, aprovação, feed e exportação 9:16 (testada de ponta a ponta)
- [ ] Reels — próxima fase: calendário e publicação pela API oficial da Meta

- [ ] Apply the layout from the GitHub repo StartupsG8/Clauthorhoje-whatsapp — blocked: repo is private; need it public for a moment or a ZIP download ("Code → Download ZIP")
- [ ] Replace the invalid Gemini key for remaining direct-provider features; Influencer IA now uses built-in AI Gateway
- [ ] Import existing data and users — waiting on exports
- [x] Estúdio: after "Criar", show simulated images → pick one → simulated video preview (10s/14s/20s) → upgrade checkout
- [x] Video upgrade price: R$ 42,00 for any length
- [ ] Validar pagamentos de planos, créditos e upgrades exclusivamente pelo Mercado Pago; sem habilitar Stripe.
- [x] WhatsApp: agents receive messages and reply (text + images), with "who the agents answer" choice
- [ ] WhatsApp live test — blocked: Evolution server address has no valid HTTPS certificate / route (shows "404 page not found"); needs fixing on the server side
- [ ] Evolution global key and Gemini key — waiting on user (secure forms)
- [ ] User account + admin access — waiting on user to sign up
- [x] Mark the 10 not-yet-configured teams (Jurídico, Marketing, Conteúdo etc.) as "Em breve" in the chat picker and on the site, so only Reels IA and Influencer IA are selectable
- [x] Home page: "one click, the agents create everything" copy + live one-click demo
- [x] Sign-up: Google button and no email confirmation step (user chose)
- [x] Estúdio: AI proposal of concept and texts from objective, audience and product (signed-in only)
- [x] Responsive agent chat redesign: agents on the left, live action on the right, in both the user workspace and the public site demo
- [x] Public site: white background with dark text; keep referenced team, live-chat and pricing sections black; leave signed-in app unchanged
- [x] Public header: white Apple-style hero instead of pink
- [x] Apply uploaded C logo to favicon and collapsible workspace sidebar
- [x] Remove user-facing API token area
- [x] Activate Time de Influencer IA in the backend and verify script + 4s video with demo@clauthor.com (1 credit charged, video completed)
- [x] Move Influencer IA creation into the workspace chat with real live progress and a playable 8s result; require product photo, simplify scripts and preserve the video on return
- [x] WhatsApp: automatic, idempotent greeting with the contracted service (unit tested; live delivery still depends on the Evolution certificate repair)
- [x] Workspace activity page: open WhatsApp conversations, generated videos and current credit balance (verified with demo account on desktop/mobile)

- [x] Álbum: conta comum sem saldo identificada; continuação abre checkout, botões e tour no painel verificados em dois celulares e desktop, direção de identidade corrigida e testada; sem cobranças reais.
- [ ] Álbum: pagamento bancário e nova prévia com a foto do cliente — aguardam publicação e teste do usuário; não criar cobrança real por conta própria.
