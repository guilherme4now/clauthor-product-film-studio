/**
 * Catalog of the 9 official agency Brand Identity Mockup Boards (`public/brand-mockups/board-01.jpg`..`board-09.jpg`).
 * Each board shows a complete studio brand showcase using the placeholder brand "CLAUTHOR".
 * When the customer selects or generates their brand, Nano Banana replaces every occurrence
 * of "CLAUTHOR", its placeholder "C•" icon, slogans, contact info, and palette with the
 * customer's chosen brand identity while preserving the exact studio photography and layout.
 */
import type { ImageAspectRatio } from '@/lib/ai/ai-failover.server';

export type BrandMockupBoardId =
  | 'board-01'
  | 'board-02'
  | 'board-03'
  | 'board-04'
  | 'board-05'
  | 'board-06'
  | 'board-07'
  | 'board-08'
  | 'board-09';

export interface BrandMockupBoardSpec {
  id: BrandMockupBoardId;
  title: string;
  subtitle: string;
  itemsSummary: string;
  templateSrc: string;
  aspectRatio: ImageAspectRatio;
  width: number;
  height: number;
  layoutNotes: string;
}

export const BRAND_MOCKUP_BOARDS: readonly BrandMockupBoardSpec[] = [
  {
    id: 'board-01',
    title: 'Prancha 01 · Kit Essencial (9 peças)',
    subtitle: 'Boné, Logo, Sacola Kraft, Pattern, Caderno, Garrafa, Moletom, Celular & Cartões',
    itemsSummary: '9 aplicações em grade 3×3',
    templateSrc: '/brand-mockups/board-01.jpg',
    aspectRatio: '1:1',
    width: 1024,
    height: 1024,
    layoutNotes:
      '3x3 square studio grid featuring: (1) embroidered dad cap, (2) centered brand logo tile, (3) kraft paper shopping bag, (4) seamless monogram repeat pattern tile, (5) hardcover notebook with foil-stamped logo + pen, (6) insulated matte metal bottle, (7) folded crewneck sweatshirt with chest logo, (8) hand holding smartphone showing brand splash screen, (9) front & back business cards + enamel pin.',
  },
  {
    id: 'board-02',
    title: 'Prancha 02 · Streetwear & Packaging',
    subtitle: 'Ecobag, Sacola Boutique, Moletom no Modelo, Camiseta Costas, Tags, Boné & Caixa',
    itemsSummary: '8 aplicações fashion & varejo',
    templateSrc: '/brand-mockups/board-02.jpg',
    aspectRatio: '4:5',
    width: 768,
    height: 1024,
    layoutNotes:
      'Editorial fashion brand board featuring: canvas tote bag with brand slogan, luxury paper shopping bag with tagline, model wearing hoodie with chest logo, centered brand logo tile, hanging oversized t-shirt back print with brand slogan & logo, twin hangtags with string, embroidered cap on stone, and rigid gift box with side tagline.',
  },
  {
    id: 'board-03',
    title: 'Prancha 03 · Executivo & Digital',
    subtitle: 'Polo + Ecobag + Boné, Smartwatch, Celular + Caneca, Cartão Foil, Notebook & Garrafas',
    itemsSummary: '6 aplicações corporativas + rodapé',
    templateSrc: '/brand-mockups/board-03.jpg',
    aspectRatio: '4:5',
    width: 768,
    height: 1024,
    layoutNotes:
      'Corporate brand showcase grid featuring: folded polo shirt + canvas tote + cap flatlay, smartwatch on wrist showing brand dial, smartphone + matte coffee mug on wooden desk, metallic foil front & back business cards with contact details, open laptop displaying brand mark on sunlit desk, twin insulated sports bottles outdoors, and bottom contact bar.',
  },
  {
    id: 'board-04',
    title: 'Prancha 04 · Vibrante Pop & Editorial',
    subtitle: 'Logo, Boné, Sacola, Moletom, Copos Duplos, Tags, Ecobag, Smartwatch & Monitor',
    itemsSummary: '9 aplicações alto contraste 3×3',
    templateSrc: '/brand-mockups/board-04.jpg',
    aspectRatio: '1:1',
    width: 1024,
    height: 1024,
    layoutNotes:
      'High-contrast 3x3 square brand identity grid featuring: primary logo lockup, embroidered cap, luxury paper shopping bag, pullover hoodie, pair of dual-tone takeaway cups, dual apparel hangtags, canvas tote bag, smartwatch + business cards flatlay, and desktop monitor displaying the brand logo.',
  },
  {
    id: 'board-05',
    title: 'Prancha 05 · Luxo Boutique & Cosmético',
    subtitle: 'Placa Fachada, Cosmético, Relevo 3D, Copo, Caixa Gaveta, Moletom, Sacola, Polo & Kit',
    itemsSummary: '12 aplicações premium 3×4',
    templateSrc: '/brand-mockups/board-05.jpg',
    aspectRatio: '9:16',
    width: 576,
    height: 1024,
    layoutNotes:
      'Vertical 3x4 luxury boutique brand presentation featuring: round illuminated blade storefront sign, cosmetic tube on travertine stone, 3D embossed wall plaque, gourmet coffee cup, sliding drawer gift box, premium hoodie on hanger, boutique paper bag, front & back business cards, stainless bottle, twin quality hangtags, folded polo shirt, and rigid packaging box.',
  },
  {
    id: 'board-06',
    title: 'Prancha 06 · Identidade 360° Completa',
    subtitle: 'Paleta, Poster, Ecobag, Site, Caderno, Fachada 3D, Unboxing, Papelaria, Relógio & MUB',
    itemsSummary: '13 aplicações completas de agência',
    templateSrc: '/brand-mockups/board-06.jpg',
    aspectRatio: '4:5',
    width: 768,
    height: 1024,
    layoutNotes:
      'Full 360-degree agency case-study board featuring: logo + color swatches + slogan card, brand poster, hanging canvas tote, laptop + smartphone website preview, debossed notebook + pen + card, cap + zip hoodie, 3D architectural building facade sign, tumbler + mug, open unboxing mailer box + shopping bag, complete stationery + lanyard badge, smartwatch + silicone wristbands, stacked business cards, and street bus-shelter billboard.',
  },
  {
    id: 'board-07',
    title: 'Prancha 07 · Café, Fachada & Papelaria',
    subtitle: 'Logo + Slogan, Copo + Saco Kraft, Placa Fachada, Papelaria, Boné, Cartões & Tipografia',
    itemsSummary: '7 aplicações minimalistas + guia',
    templateSrc: '/brand-mockups/board-07.jpg',
    aspectRatio: '4:5',
    width: 768,
    height: 1024,
    layoutNotes:
      'Minimalist craft brand board featuring: primary logo + slogan hero tile, takeaway coffee cup + kraft bakery bag on cafe counter, architectural rectangular storefront blade sign, blind-debossed notebook + pen + letterhead + envelope, embroidered cap on wood, business cards on stone block, and app icon + typography specimen + monogram pattern block.',
  },
  {
    id: 'board-08',
    title: 'Prancha 08 · Tech, Paleta & Merch',
    subtitle: 'Paleta HEX, Smartwatch, Cartões, Notebook + Garrafa, Outdoor, Caneca + App & Camiseta',
    itemsSummary: '7 aplicações modernas com paleta HEX',
    templateSrc: '/brand-mockups/board-08.jpg',
    aspectRatio: '4:5',
    width: 768,
    height: 1024,
    layoutNotes:
      'Modern tech & lifestyle brand board featuring: 3-color palette bar with exact HEX codes updated to the customer brand palette, smartwatch with colored strap, thick stacked business cards, laptop + water bottle on dark desk, person holding branded bottle outdoors, ceramic coffee mug + smartphone on slate, and folded t-shirt + debossed notebook.',
  },
  {
    id: 'board-09',
    title: 'Prancha 09 · Apresentação Digital & QR',
    subtitle: 'Header Marca, Notebook Landing Page, 4 Pilares, Garrafas, Smartwatch & Cartão QR',
    itemsSummary: '6 blocos de apresentação comercial',
    templateSrc: '/brand-mockups/board-09.jpg',
    aspectRatio: '9:16',
    width: 576,
    height: 1024,
    layoutNotes:
      'Vertical commercial brand pitch sheet featuring: top brand logo + 3-word slogan banner, laptop displaying brand website + mug + pen + card, 4 brand pillars icon strip adapted to the customer business, dual branded water bottles (solid + monogram pattern), smartwatch + branded silicone wristbands, and front/back business cards with QR code and customer domain.',
  },
] as const;

/** Only unfinished boards belong to the bulk creation action. */
export function pendingBrandMockupBoards(saved: readonly { boardId?: string | null; aiImageUrl?: string | null }[]): BrandMockupBoardSpec[] {
  return BRAND_MOCKUP_BOARDS.filter(board => !saved.some(item => item.boardId === board.id && item.aiImageUrl));
}

export function getBrandMockupBoard(boardId: string): BrandMockupBoardSpec | undefined {
  return BRAND_MOCKUP_BOARDS.find((b) => b.id === boardId);
}
