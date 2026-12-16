/**
 * Curated 3D Studio Reference Showcase for Graphic Materials & Logos (`public/brand-references/`).
 *
 * All assets are Clauthor-owned original studio renders/references so every user immediately sees
 * studio-grade 3D visual quality (business card, Stanley-style thermal tumbler, ceramic mug,
 * executive backpack, embroidered cap, thermal bottle, packaging, bag, stationery, uniform, facade,
 * and 3D/clean logo styles) and can adapt any piece to their own brand via Nano Banana in 1 click.
 */

export type GraphicMaterialCategory = 'brindes' | 'papelaria' | 'vestuario' | 'embalagem';

export interface GraphicMaterialShowcaseItem {
  id: string;
  title: string;
  subtitle: string;
  category: GraphicMaterialCategory;
  badge: string;
  imageUrl: string;
  aspectRatio: '1:1' | '4:3' | '4:5';
  tags: string[];
  /** Ready-to-use Nano Banana studio instruction template (brand name/colors injected at runtime). */
  nanoBananaInstruction: string;
}

export interface LogoReferenceShowcaseItem {
  id: string;
  title: string;
  subtitle: string;
  styleTag: string;
  imageUrl: string;
  notes: string;
}

export const GRAPHIC_MATERIAL_CATEGORY_LABELS: Record<'all' | GraphicMaterialCategory, string> = {
  all: 'Todos (11)',
  brindes: 'Copo Stanley, Caneca & Brindes',
  papelaria: 'Cartão & Papelaria',
  vestuario: 'Mochila, Boné & Uniforme',
  embalagem: 'Embalagem, Sacola & Fachada',
};

export const GRAPHIC_MATERIALS_3D_SHOWCASE: readonly GraphicMaterialShowcaseItem[] = [
  {
    id: 'mat-business-card-3d',
    title: 'Cartão de Visita 3D Premium',
    subtitle: 'Papel algodão fosco preto & creme com hot stamping em pedestal de travertino',
    category: 'papelaria',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/business-card-3d.jpg',
    aspectRatio: '4:3',
    tags: ['cartão de visita', 'papelaria', 'hot stamping', '3d'],
    nanoBananaInstruction:
      'Render 3D fotorrealista de estúdio: cartões de visita em papel algodão fosco 400g empilhados sobre pedra travertino, aplicando fielmente o logo, nome e paleta da marca com acabamento em relevo metálico e iluminação direcional suave.',
  },
  {
    id: 'mat-tumbler-stanley-3d',
    title: 'Copo Térmico 3D (estilo Stanley)',
    subtitle: 'Inox térmico fosco com alça ergonômica, tampa, canudo e gravação a laser',
    category: 'brindes',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/tumbler-stanley-3d.jpg',
    aspectRatio: '4:3',
    tags: ['copo térmico', 'stanley', 'brinde', 'inox', 'laser', '3d'],
    nanoBananaInstruction:
      'Render 3D fotorrealista de estúdio: copo térmico de aço inox estilo Stanley com alça lateral ergonômica, tampa e canudo reutilizável nas cores da marca, com o símbolo e nome gravados a laser centralizados na frente sobre pedestal de concreto minimalista.',
  },
  {
    id: 'mat-mug-3d',
    title: 'Caneca Cerâmica 3D',
    subtitle: 'Caneca fosca de cerâmica artesanal em mesa de madeira com luz natural',
    category: 'brindes',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/mug-3d.jpg',
    aspectRatio: '4:3',
    tags: ['caneca', 'cerâmica', 'café', 'brinde', 'escritório', '3d'],
    nanoBananaInstruction:
      'Fotografia 3D de estúdio: caneca de cerâmica fosca premium na cor principal da marca sobre mesa de madeira com iluminação natural suave, estampando fielmente o logo e nome da marca na frente.',
  },
  {
    id: 'mat-backpack-3d',
    title: 'Mochila Executiva 3D',
    subtitle: 'Mochila urbana estruturada fosca com emblema metálico discreto',
    category: 'vestuario',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/backpack-3d.jpg',
    aspectRatio: '4:3',
    tags: ['mochila', 'executiva', 'brinde', 'corporativo', '3d'],
    nanoBananaInstruction:
      'Render 3D fotorrealista de estúdio: mochila executiva minimalista estruturada em nylon balístico fosco e detalhes em couro sobre bloco arquitetônico escuro, com emblema metálico escovado do símbolo da marca no bolso frontal.',
  },
  {
    id: 'mat-cap-3d',
    title: 'Boné Estruturado 3D',
    subtitle: 'Boné dad hat em sarja pesada com bordado frontal em alto-relevo',
    category: 'vestuario',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/cap-3d.jpg',
    aspectRatio: '1:1',
    tags: ['boné', 'bordado', 'merch', 'vestuário', '3d'],
    nanoBananaInstruction:
      'Fotografia 3D de estúdio: boné estruturado em algodão sarja na cor da marca com o símbolo da marca bordado em alto-relevo limpo na frente, iluminação editorial suave evidenciando costura e trama do tecido.',
  },
  {
    id: 'mat-bottle-thermal-3d',
    title: 'Garrafa Térmica Metálica 3D',
    subtitle: 'Garrafa inox fosca flutuante com tampa metálica e pintura acetinada',
    category: 'brindes',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/bottle-thermal-3d.jpg',
    aspectRatio: '1:1',
    tags: ['garrafa térmica', 'squeeze', 'inox', 'brinde', '3d'],
    nanoBananaInstruction:
      'Render 3D fotorrealista de estúdio: garrafa térmica metálica fosca com tampa metálica na cor primária da marca em composição limpa flutuante, com o logo da marca aplicado em alto contraste no centro.',
  },
  {
    id: 'mat-packaging-box-3d',
    title: 'Embalagem Caixa Gaveta 3D',
    subtitle: 'Caixa rígida boutique com gaveta deslizante e acabamento em foil metálico',
    category: 'embalagem',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/packaging-box-3d.jpg',
    aspectRatio: '4:5',
    tags: ['embalagem', 'caixa rígida', 'unboxing', 'boutique', '3d'],
    nanoBananaInstruction:
      'Fotografia 3D de estúdio: embalagem rígida boutique estilo caixa gaveta nas cores da marca com relevo metálico do logo e nome na tampa superior, luz suave lateral destacando textura do papel.',
  },
  {
    id: 'mat-shopping-bag-3d',
    title: 'Sacola Boutique 3D',
    subtitle: 'Sacola estruturada fosca com alça de cordão e grafismo da marca',
    category: 'embalagem',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/shopping-bag-3d.jpg',
    aspectRatio: '4:5',
    tags: ['sacola', 'varejo', 'embalagem', 'loja', '3d'],
    nanoBananaInstruction:
      'Fotografia 3D de estúdio: sacola boutique de papel rígido fosco com alças de cordão nas cores oficiais da marca e logo centralizado em destaque sobre superfície neutra minimalista.',
  },
  {
    id: 'mat-stationery-3d',
    title: 'Kit Papelaria Completa 3D',
    subtitle: 'Caderno capa dura em baixo-relevo, papel timbrado A4, envelope e caneta',
    category: 'papelaria',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/stationery-3d.jpg',
    aspectRatio: '4:3',
    tags: ['papelaria', 'caderno', 'timbrado', 'envelope', 'caneta', '3d'],
    nanoBananaInstruction:
      'Fotografia zenital 3D de estúdio: kit completo de papelaria corporativa (caderno capa dura com logo em baixo-relevo, caneta executiva, papel timbrado A4 e envelope) nas cores da marca sobre mesa clara com sombras naturais.',
  },
  {
    id: 'mat-uniform-polo-3d',
    title: 'Kit Uniforme & Ecobag 3D',
    subtitle: 'Camisa polo bordada no peito, ecobag de algodão cru e boné coordenado',
    category: 'vestuario',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/uniform-polo-3d.jpg',
    aspectRatio: '1:1',
    tags: ['uniforme', 'camisa polo', 'ecobag', 'equipe', '3d'],
    nanoBananaInstruction:
      'Fotografia flatlay 3D de estúdio: kit de uniforme corporativo com camisa polo na cor da marca, ecobag de algodão e boné coordenado, todos com o logo da marca bordado com precisão.',
  },
  {
    id: 'mat-facade-sign-3d',
    title: 'Placa de Fachada Arquitetônica 3D',
    subtitle: 'Sinalização externa metálica luminosa fixada em fachada contemporânea',
    category: 'embalagem',
    badge: '3D Estúdio',
    imageUrl: '/brand-references/facade-sign-3d.jpg',
    aspectRatio: '4:3',
    tags: ['fachada', 'placa', 'letreiro', 'ponto de venda', 'arquitetura', '3d'],
    nanoBananaInstruction:
      'Fotografia arquitetônica 3D externa: placa luminosa metálica retangular fixada em fachada contemporânea de concreto exibindo o símbolo e nome da marca com iluminação sofisticada.',
  },
];

export const LOGO_REFERENCE_SHOWCASE: readonly LogoReferenceShowcaseItem[] = [
  {
    id: 'logo-ref-3d-plaque',
    title: 'Emblema 3D em Relevo Metálico',
    subtitle: 'Aplicação arquitetônica de alto padrão em placa fosca com relevo dourado',
    styleTag: '3D Luxo / Arquitetônico',
    imageUrl: '/brand-references/logo-3d-plaque.jpg',
    notes: 'Ideal para clínicas, escritórios, moda premium, gastronomia autoral e marcas de alto ticket.',
  },
  {
    id: 'logo-ref-hero-dark',
    title: 'Assinatura Editorial com Slogan',
    subtitle: 'Símbolo forte + wordmark tipográfico limpo sobre fundo escuro profundo',
    styleTag: 'Editorial / Corporativo',
    imageUrl: '/brand-references/logo-hero-dark.jpg',
    notes: 'Excelente legibilidade em apresentações, sites, fachadas e materiais institucionais.',
  },
  {
    id: 'logo-ref-clean-mark',
    title: 'Símbolo Geométrico Escalável',
    subtitle: 'Construção minimalista de alto contraste pronta para favicon, avatar e vetorização',
    styleTag: 'Minimalista / Escalável',
    imageUrl: '/brand-references/logo-clean-mark.jpg',
    notes: 'Mantém leitura imediata em bordados de boné, gravação a laser em copo térmico e ícones pequenos.',
  },
];
