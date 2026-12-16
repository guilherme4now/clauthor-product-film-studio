# Biblioteca Administrativa de Grades Multi-Post (3×3, 3×4 e Arranjos Customizados)

Implementada em:
- Pure grid/crop engine: `src/lib/branding/reference-grid-splitter.ts`
- Análise individual & síntese visual: `src/lib/branding/reference-analyzer.server.ts`
- UI administrativa: `src/components/admin/reference-grid-cropper.tsx` (em `/admin?tab=references`)

## 1. Objetivo

Permitir que o administrador do Clauthor suba uma única imagem vertical contendo vários posts de referência (ex.: grade 3×3 com 9 posts ou 3×4 com 12 posts), separe cada post individualmente, revise/ajuste os recortes e publique a coleção curada por segmento (beleza, barbearia, gastronomia, saúde, moda, construção, imobiliário etc.). O cliente final não precisa enviar essa imagem.

## 2. Fluxo Administrativo

1. **Upload da imagem completa** (a imagem original é preservada intacta com referência ao `sourceImageUrl`).
2. **Detecção automática de linhas e colunas** (`detectGridLayout`) baseada em razão de aspecto e espaçamento (3×3, 3×4, 2×3, 4×4), com opção de **ajuste manual** de linhas, colunas, margens e espaçamento (`gutterX`, `gutterY`).
3. **Recorte manual com o mouse** diretamente sobre o preview da imagem inteira para desenhar ou ajustar regiões arbitrárias.
4. **Preview individual de cada recorte** (extraído via `<canvas>` no navegador), com:
   - exclusão de recortes incorretos (`included: false`),
   - classificação individual por categoria/material e papel de referência (`composition`, `palette`, `typography`, `mockup`, `material`, `photography`),
   - **revisão e confirmação obrigatória** pelo administrador antes da publicação (a imagem inteira nunca é tratada como um único post).
5. **Análise individual de cada recorte** (`analyzeCropAttributesServer`) extraindo 13 atributos estruturados:
   - proporção, paleta, estrutura, hierarquia de texto, tipografia aproximada, posição do logo, tipo de imagem, iluminação, textura, densidade visual, estilo de CTA, estilo fotográfico e elementos recorrentes.
6. **Síntese do Documento de Direção Visual** (`synthesizeVisualDirectionDocument`):
   - consolida paleta, tipografia, iluminação, espaço negativo, ritmo de CTA e **regras anti-cópia** explícitas (*"usar como direção visual, sem copiar textos, logos, marcas ou layouts específicos"*).

## 3. Publicação na Biblioteca da Plataforma

Ao confirmar, o servidor (`publishReferenceGridCollectionServer`) salva:
- o documento da coleção (`ReferenceGridCollection`) preservando a imagem original e a síntese visual, e
- um asset individual (`visibility: 'platform_reference'`, `managedBy: 'admin'`, `approvalStatus: 'approved'`) para cada recorte aprovado, imediatamente indexado para busca semântica.
