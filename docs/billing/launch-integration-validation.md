# Branch de validação de lançamento — 18/12/2026

Base main: 1dba2b1e2505322df055e160b652370aea1dafd7. Integra no código de teste as propostas #19 (conciliação financeira), #20 (catálogo e direitos avulsos) e #21 (rota pública). Não altera a main nem autoriza publicação. Não aplica migração, não executa pagamentos e não modifica dados.

## Conflitos e decisões
- Quatro conflitos em três arquivos (StudioHero, StudioGallery, EstudioPage) conciliados: estúdio geral exibe todos os publicados, rotas específicas filtram apenas o álbum correspondente e permitem acessar o catálogo completo.
- Proteções de acesso do PR #20 preservadas; o Postiz permanece restrito conforme esse PR. Publicação direta de uma arte adquirida por cliente avulso requer autorização limitada a mídias próprias e teste separado; compartilhamento nativo não equivale a publicação automática.
- Nenhum arquivo gerado nem migração foi editado nesta integração.

## Validação executada
26 casos passaram usando Node test (12 casos financeiros originais e execução dos 14 casos unitários de escopo, acesso e links com adaptação do harness Vitest para Node assert). Sem teste de navegador neste branch ou build integral; não confundir as verificações isoladas com validação da produção.

## Critérios antes de integrar na main/publicar
1. Compilação integral no preview e geração automática da árvore de rotas.
2. Testar URLs diretas Pet, Bebê, Casal, Produto e customizadas; confirmar que rascunhos e ocultos não aparecem. Testar catálogo geral, seleção 15/15, navegação e upload.
3. Validar a migração de cobrança em banco isolado do Lovable, existência do journal billing_credit_operations, RLS e rollback, antes de qualquer teste de pagamento. Sem replay histórico automático.
4. Mercado Pago sandbox: Pix, cartão, renovação, cancelamento/estorno, 15ª/16ª imagem, concorrência e retomada; clientes com direito independente preservados.
5. Testar geração com falha parcial, recuperação individual, persistência, download e compartilhamento móvel. Validar conexão e publicação social sem permitir acesso a módulos não contratados.
6. Confirmar compilação e testes completos, conciliar eventuais mudanças recentes da main e obter aprovação de publicação.
