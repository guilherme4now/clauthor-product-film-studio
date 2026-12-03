import { GALLERY_ITEMS } from '@/lib/studio-content';

export type AlbumSubjectType = 'pet' | 'produto' | 'familia' | 'bebe';
export type PetSpeciesTag = 'both' | 'dog' | 'cat';

export type StudioAlbumScene = {
  id: string;
  title: string;
  alt: string;
  src: string;
  storagePath?: string;
  swapPrompt: string;
  subjectType: AlbumSubjectType;
  /** Which uploaded pets this prompt supports (default 'both' — works for both dogs and cats). */
  petSpecies?: PetSpeciesTag;
  /** Species shown in the sample thumbnail, used only for browsing filter (Dog / Cat). */
  referenceSpecies?: 'dog' | 'cat';
  categories: string[];
  width?: number;
  height?: number;
  isBuiltIn?: boolean;
  createdAt?: string;
};

export type StudioAlbum = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  theme: string;
  badge?: string;
  subjectType: AlbumSubjectType;
  coverSrc: string;
  showInEstudio: boolean;
  showInChat: boolean;
  isPublished: boolean;
  isBuiltIn?: boolean;
  scenes: StudioAlbumScene[];
  updatedAt: string;
};

export type StudioAlbumsStore = {
  version: number;
  albums: StudioAlbum[];
  deletedAlbumIds: string[];
  deletedSceneIds: string[];
};

export const EMPTY_STUDIO_ALBUMS_STORE: StudioAlbumsStore = {
  version: 1,
  albums: [],
  deletedAlbumIds: [],
  deletedSceneIds: [],
};

export const PET_ALBUM_ID = 'album-pets';
export const NATAL_ALBUM_ID = 'album-natal-produtos';

export function slugifyAlbumTitle(title: string): string {
  const clean = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return clean || `album-${Date.now()}`;
}

export function buildDefaultSwapPrompt(input: {
  title: string;
  alt?: string;
  subjectType: AlbumSubjectType;
  theme?: string;
  petSpecies?: PetSpeciesTag;
}): string {
  const sceneContext = input.alt?.trim() || input.title.trim();
  const themeLabel = input.theme?.trim() ? ` (${input.theme.trim()})` : '';

  if (input.subjectType === 'pet') {
    const speciesClause =
      input.petSpecies === 'dog'
        ? 'the exact dog from Image 2'
        : input.petSpecies === 'cat'
          ? 'the exact cat from Image 2'
          : 'the exact pet (dog or cat) from Image 2';
    return [
      `Replace ONLY the pet in Image 1 with ${speciesClause} inside this exact scene: ${sceneContext}${themeLabel}.`,
      'Preserve 100% of the uploaded pet’s real species (whether dog or cat), breed, coat colors, fur length, markings, eye color, ear shape, nose/snout, whiskers and natural expression.',
      'Adapt any costume, hat, antlers, blanket or festive accessories naturally to the uploaded pet’s real anatomy and size without distorting its face.',
      'Keep the exact background, props, color grading, studio lighting, shadows and cinematic depth of field from Image 1. Ultra-photorealistic 8K pet portrait, no watermarks or text.',
    ].join(' ');
  }

  if (input.subjectType === 'produto') {
    return [
      `Replace ONLY the featured product in Image 1 with the EXACT product from Image 2 inside this scene: ${sceneContext}${themeLabel}.`,
      'Preserve label typography, logo, shape, cap, colors, reflections and proportions with 100% fidelity.',
      'Keep the exact composition, lighting, shadows, props and commercial luxury art direction of Image 1. Photorealistic studio advertising photo, no watermarks.',
    ].join(' ');
  }

  if (input.subjectType === 'bebe') {
    return [
      `Place the exact baby from Image 2 naturally into the scene of Image 1: ${sceneContext}${themeLabel}.`,
      'Preserve facial identity, expression, skin tone, hair and delicate proportions faithfully while matching soft studio lighting, wardrobe and background of Image 1.',
    ].join(' ');
  }

  return [
    `Place the exact people/family from Image 2 naturally into the scene of Image 1: ${sceneContext}${themeLabel}.`,
    'Preserve facial identities, hair, expressions and natural poses while maintaining the outfits, festive atmosphere, lighting and editorial composition of Image 1.',
  ].join(' ');
}

export const BUILTIN_PET_SCENES: StudioAlbumScene[] = [
  {
    id: 'pet-rena-neve-gato',
    title: 'Rena na Neve · Estúdio Teal',
    alt: 'Pet usando tiara de chifres de rena dourados de pelúcia e suéter vermelho de Natal com estampas festivas em fundo azul-petróleo nevado.',
    src: '/images/pets/pet-rena-neve-gato.jpg',
    swapPrompt:
      'Replace ONLY the tabby cat in Image 1 with the exact pet (cat or dog) from Image 2, sitting upright facing directly into the lens. Fit the red holiday sweater with gingerbread and snowman prints naturally on its torso and rest the golden plush reindeer antler headband cleanly over its head with fine snowflakes dusting the fur (adapting naturally to either feline or canine ear anatomy). Preserve 100% of the uploaded pet’s species, fur pattern, whiskers, eye color, ear shape and facial identity. Maintain the exact teal studio background, falling white snow particles, snow-dusted floor and crisp editorial lighting of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'cat',
    categories: ['Pets', 'Natal', 'Estúdio'],
    width: 815,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-bolas-natal-gato',
    title: 'Mar de Bolas de Natal',
    alt: 'Close-up encantador de pet espiando bem no centro de um mar de bolas de Natal vermelhas, douradas e prateadas com glitter.',
    src: '/images/pets/pet-bolas-natal-gato.jpg',
    swapPrompt:
      'Replace ONLY the kitten peeking out in Image 1 with the exact pet (cat or dog) from Image 2, keeping the exact close-up framing with the pet’s face and ears peeking sweetly from the center of a dense bed of glossy, matte and glittery red, gold and silver Christmas ornaments. Preserve 100% of the uploaded pet’s real species, coat color, markings, eyes, whiskers/snout and expression. Match the warm festive reflections on the ornaments, creamy shallow depth of field, soft foreground bokeh balls and crisp focus on the pet’s eyes from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'cat',
    categories: ['Pets', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-bengalas-neve-cachorro',
    title: 'Alameda de Bengalas Doces',
    alt: 'Pet usando pijama listrado vermelho e branco com punhos verdes e estrela brilhante na cabeça em uma alameda mágica de bengalas doces gigantes na neve.',
    src: '/images/pets/pet-bengalas-neve-cachorro.jpg',
    swapPrompt:
      'Replace ONLY the cream dog in Image 1 with the exact pet (dog or cat) from Image 2, seated attentively in the middle of the magical snowy lane lined with giant arching red-and-white candy canes and wrapped Christmas gifts. Dress the uploaded pet in the exact red-and-white striped pajama shirt with green trim and add the small softly glowing star perched atop its head. Preserve 100% of the uploaded pet’s real species, breed, coat color, markings, eyes and joyful expression. Keep the exact snowy bokeh, fairy lights, peppermint sprinkles on the ground and bright winter wonderland lighting of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Editorial'],
    width: 571,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-familia-pijama-gato',
    title: 'Noite de Natal em Família',
    alt: 'Pet com gorro de Papai Noel no centro de uma família sorridente usando pijamas xadrez vermelho diante da árvore iluminada e lareira.',
    src: '/images/pets/pet-familia-pijama-gato.jpg',
    swapPrompt:
      'Replace ONLY the fluffy cream cat in the center of Image 1 with the exact pet (cat or dog) from Image 2, resting lovingly between the smiling children on the cozy rug while wearing the red velvet Santa hat with white plush trim. Preserve 100% of the uploaded pet’s species, coat color, markings, eyes, ears and proportions naturally so the children’s hands rest gently against its fur. Keep the entire smiling family in matching red plaid pajamas, the glowing Christmas tree, warm fireplace and golden cozy holiday ambiance of Image 1 completely intact.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'cat',
    categories: ['Pets', 'Natal', 'Família'],
    width: 1024,
    height: 571,
    isBuiltIn: true,
  },
  {
    id: 'pet-papai-noel-presentes',
    title: 'Pequeno Papai Noel · Presentes',
    alt: 'Pet vestido com roupinha completa de Papai Noel e gorro ao lado de saco de juta transbordando presentes, cortina vermelha e luzes bokeh com neve.',
    src: '/images/pets/pet-papai-noel-presentes.jpg',
    swapPrompt:
      'Replace ONLY the caramel pomeranian in Image 1 with the exact pet (dog or cat) from Image 2, seated proudly on the soft grey fur rug. Dress the uploaded pet in the exact red velvet Santa suit with white plush trim, black belt with golden buckle and miniature red Santa hat tilted charmingly on top of its head (adapting cleanly to dog or cat ears). Preserve 100% of the uploaded pet’s real species, coat colors, fur texture, face, eyes and cheerful expression. Keep the burlap sack overflowing with red and kraft gifts, pinecones, crimson velvet drapes, warm golden bokeh lights and gentle snow particles from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-manta-bolas-flatlay',
    title: 'Aconchego na Manta · Flat Lay',
    alt: 'Foto de cima de pet sorridente envolto em manta sherpa branca felpuda usando gorrinho de tricô natalino com laço xadrez e guizo, cercado por bolas douradas e vermelhas.',
    src: '/images/pets/pet-manta-bolas-flatlay.jpg',
    swapPrompt:
      'Replace ONLY the dog in the center of Image 1 with the exact pet (dog or cat) from Image 2, photographed from directly above (top-down flat lay) looking happily up at the camera while snuggled inside the cozy red-and-cream Nordic knit hood with white sherpa lining and tiny plaid bow with golden bell. Preserve 100% of the uploaded pet’s real species, breed, coat markings, ears, eyes and warm expression. Keep the exact fluffy cream sherpa blanket nest, scattered and suspended gold, rose-gold and crimson Christmas baubles, and glowing warm string lights from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Lifestyle'],
    width: 571,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-colo-papai-noel',
    title: 'No Colo do Papai Noel',
    alt: 'Pet usando gorrinho de Natal confortavelmente abraçado no colo do Papai Noel sorridente em poltrona clássica diante da árvore iluminada e lareira.',
    src: '/images/pets/pet-colo-papai-noel.jpg',
    swapPrompt:
      'Replace ONLY the fluffy dog held in Santa’s lap in Image 1 with the exact pet (dog or cat) from Image 2, nestled securely and comfortably in Santa Claus’s warm embrace wearing the cute miniature red-and-white Santa hat. Preserve 100% of the uploaded pet’s real species, coat colors, markings, size proportion, eyes and sweet expression while keeping Santa’s hands gripping gently and naturally. Keep Santa Claus’s joyful face, red velvet suit, carved wooden armchair, glowing fireplace, garlanded brick mantel and decorated Christmas tree from Image 1 unchanged.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Editorial'],
    width: 764,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-lareira-papai-noel',
    title: 'Lareira Aconchegante de Natal',
    alt: 'Pet vestido de Papai Noel com gorro e casaco de veludo vermelho sentado diante de uma lareira acesa com meias natalinas, saco de presentes e árvore.',
    src: '/images/pets/pet-lareira-papai-noel.jpg',
    swapPrompt:
      'Replace ONLY the cream dog in Image 1 with the exact pet (dog or cat) from Image 2, seated in the foreground wearing the plush red velvet Santa coat with white fur trim and tilted Santa hat with fluffy white pom-pom. Preserve 100% of the uploaded pet’s real species, breed, coat color, fur texture, eyes, nose and gentle smile. Keep the exact stone hearth with glowing crackling fireplace, four red Christmas stockings hanging above, burlap gift sack stuffed with colorful wrapped presents and lit Christmas tree on the right from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Lifestyle'],
    width: 764,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-circulo-presentes-flatlay',
    title: 'Círculo de Presentes · Vista Aérea',
    alt: 'Foto de cima de pet sorridente sentado no centro de um círculo de caixas de presentes em papel kraft e vermelho metálico com laços de cetim e pinheiros.',
    src: '/images/pets/pet-circulo-presentes-flatlay.jpg',
    swapPrompt:
      'Replace ONLY the caramel dog in the center of Image 1 with the exact pet (dog or cat) from Image 2, photographed from a high top-down angle sitting obediently and looking straight up toward the camera with bright eyes. Preserve 100% of the uploaded pet’s real species, breed, coat color, markings, fur texture, paws and joyful expression. Keep the exact dark textured floor, circular arrangement of metallic red and kraft paper gift boxes tied with gold, burgundy and emerald satin ribbons, pine branches, ornaments and warm studio overhead lighting from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
    isBuiltIn: true,
  },
];

const NATAL_PRODUCT_SWAP_PROMPTS: Record<string, string> = {
  'natal-produto-globo-cristal-neve':
    'Replace ONLY the pink box and small vial labeled "SUA MARCA AQUI" inside the clear glass Christmas ornament ball in Image 1 with the EXACT product from Image 2 nestled naturally into the fluffy white snow inside the glass sphere. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s real silhouette, label typography, logo, cap, colors and proportions. Keep Santa Claus’s white-gloved hand and plush red velvet fur cuff holding the red ribbon, the sparkling snowflakes and warm golden studio reflections on the curved glass ornament, and the rich crimson velvet backdrop from Image 1.',
  'natal-produto-times-square-3d':
    'Replace ONLY the glowing amber perfume bottle ("AURA") held by Santa Claus and remove the "THE GIFT OF AURA" brand text on the curved LED billboard in Image 1 with the EXACT product from Image 2 held heroically in giant 3D scale by Santa Claus (replacing the billboard copy with clean festive "HAPPY HOLIDAYS" snowflakes or the uploaded product’s real brand name if clearly legible, never "AURA"). Preserve 100% of the uploaded product’s real packaging, shape, label, logo, colors and luminous reflections. Keep Santa Claus popping out in 3D from the curved Times Square LED billboard, his red velvet suit, white gloves gripping the product naturally, the crowds filming with phones, yellow taxis, neon night skyline and wet street reflections of Image 1.',
  'natal-produto-avenida-paulista-gigante':
    'Replace BOTH the colossal giant smartphone monument standing on the illuminated city plaza AND the smaller smartphone held in Santa Claus’s left hand in Image 1 with the EXACT product from Image 2 — one monumental oversized hero sculpture of the uploaded product standing upright on the pedestal, and one handheld version held in Santa’s gloved hand. Remove the smartphone and Apple logo completely and preserve 100% of the uploaded product’s real shape, packaging, label, logo, colors and materials. Keep giant Santa Claus pointing enthusiastically, the golden-hour blue sky, iconic city skyscrapers, red-pillared modernist architecture, illuminated stairs and crowds taking photos from Image 1.',
  'natal-produto-pedestal-dourado-luva':
    'Replace ONLY the white perfume bottle labeled "YOUR BRAND / EAU DE PARFUM" standing on the brushed gold circular pedestal in Image 1 with the EXACT product from Image 2 centered proudly on the gold pedestal. Remove all "YOUR BRAND" placeholder text completely and preserve 100% of the uploaded product’s exact silhouette, cap, label typography, logo, colors and luxury material reflections. Adjust Santa Claus’s white-gloved fingers gently resting beside and presenting the uploaded product naturally. Keep the champagne silk fabric, faceted crystal Christmas bauble, golden ribbon box, warm bokeh holiday tree lights and dark marble surface of Image 1.',
  'natal-produto-vela-globo-arvore':
    'Replace ONLY the amber glass jar labeled "A SUA MARCA AQUI / WINTER GLOW" on the left side of the light wooden tabletop in Image 1 with the EXACT product from Image 2 placed naturally at the same hero scale and perspective. Remove all "A SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact shape, label, typography, logo, colors and realistic daylight reflections. Keep the crystal mini snow globe with snow-dusted pine tree on the right, frosted evergreen branches, light snow dust on the wood, soft natural window light and dreamy bokeh Christmas tree in the background from Image 1.',
  'natal-produto-lareira-aconchego':
    'Replace ONLY the amber candle jar ("LUME") and its leaning wooden lid on top of the stacked vintage hardcover books in Image 1 with the EXACT product from Image 2 placed heroically in the center on top of the books. Remove the "LUME" candle completely and preserve 100% of the uploaded product’s real shape, packaging, label, logo, colors and warm flickering firelight reflections. Keep the roaring cozy fireplace bokeh in the background, chunky crimson knit blanket, evergreen pine branches with pinecones, star anise, cinnamon sticks, steaming ceramic mug of hot cocoa and rustic dark wooden tabletop of Image 1.',
  'natal-produto-metro-campanha':
    'Replace the golden gift box held by Santa Claus across the large illuminated subway wall billboard on the left, the background pillar ads, and the red Christmas-wrapped metro train front and side panels in Image 1 with the EXACT product from Image 2 held proudly by Santa Claus in every ad placement. Preserve 100% of the uploaded product’s real shape, label, logo and colors cleanly inside Santa’s hands across the campaign posters and train wrap. Keep the cinematic red-lit subway station architecture, glossy reflecting platform floor, commuters in winter coats watching the arriving train, and the festive red-and-gold snowflake train wrap of Image 1.',
  'natal-produto-treno-ceu-estrelado':
    'Replace the prominent foreground emerald-green gift box (and optionally mirror hero placement on the adjacent cargo slots) in Image 1 with the EXACT product from Image 2 showcased heroically in the foreground of Santa Claus’s glowing golden sleigh flying across the starry sky. Preserve 100% of the uploaded product’s real shape, packaging, label, logo and colors with crisp warm fairy-light rim lighting without obscuring the label. Keep Santa Claus waving joyfully in his red velvet suit, the sparkling golden fairy lights wrapping the sleigh, the glowing full moon in the deep blue night sky and the snowy illuminated alpine Christmas village below from Image 1.',
  'natal-produto-shopping-paparazzi':
    'Replace ONLY the amber perfume bottle held in Santa Claus’s right white-gloved hand in Image 1 with the EXACT product from Image 2 held proudly toward the cameras, and replace the "SUA MARCA AQUI" text on both hanging red mall banners overhead with the uploaded product’s real brand name if clearly legible (or clean festive crimson holiday banners with subtle golden stars — never keeping "SUA MARCA AQUI"). Preserve 100% of the uploaded product’s real shape, packaging, label typography, logo and colors. Keep Santa Claus walking through the decorated Christmas shopping mall holding the red ribbon gift box, the DSLR photographers shooting from both foreground corners, the excited shoppers filming and the tall lit Christmas tree behind from Image 1.',
  'natal-produto-rua-paparazzi-closeup':
    'Replace ONLY the amber perfume bottle held in Santa Claus’s right white-gloved hand in Image 1 with the EXACT product from Image 2 held forward in crisp hero focus toward the lens (keeping or subtly harmonizing the luxury unbranded red-and-gold gift box in his left hand). Preserve 100% of the uploaded product’s exact silhouette, label, typography, logo, cap, colors and natural daylight reflections. Keep Santa Claus’s warm smiling face, wire-rimmed glasses, white beard, plush red velvet coat, ornate golden belt buckle and the paparazzi photographers firing flashes along the sunny city street behind from Image 1.',
  'natal-produto-bastidores-estudio-foto':
    'Replace ONLY the amber bottle held in Santa Claus’s right hand in Image 1 with the EXACT product from Image 2 held naturally toward the commercial studio camera (keeping the red gift box in his left hand clean and unbranded, and reflecting the product cleanly on the live DSLR preview screen if visible). Preserve 100% of the uploaded product’s real shape, label typography, logo, colors and softbox studio highlights. Keep Santa seated in the studio chair, the photographer’s hands operating the DSLR on tripod on the left, studio softboxes, rim lights and warm glowing fairy lights in the studio background from Image 1.',
  'natal-produto-selfie-renas-cyber':
    'Replace ONLY the amber bottle held in Santa Claus’s right black-gloved hand in Image 1 with the EXACT product from Image 2 held prominently toward the selfie camera, catching the vibrant neon magenta, cyan and warm golden holiday reflections naturally. Preserve 100% of the uploaded product’s exact silhouette, packaging, label, logo, cap and colors. Keep Santa Claus laughing joyfully, his black leather gloves, the red-and-gold geometric gift box in his left hand, the expressive reindeer wearing glowing red-gold light harnesses on both sides, the lit sleigh, futuristic neon city skyscrapers, Christmas trees and foreground smartphone edge from Image 1.',
  'natal-produto-entrevista-rua-noite':
    'Replace ONLY the amber bottle displayed inside the open luxury red-and-gold presentation box held in Santa Claus’s left hand in Image 1 with the EXACT product from Image 2 showcased proudly inside (or cleanly in front of) the presentation box while Santa points excitedly straight at it with his right index finger. Preserve 100% of the uploaded product’s real shape, packaging, label, logo, colors and warm night street glow. Keep Santa’s joyful expressive face, glasses, red velvet suit, the handheld smartphone gimbal rig and furry boom microphone on the left, glowing holiday storefronts, night traffic bokeh and festive shoppers from Image 1.',
  'natal-produto-live-shop-natal':
    'Replace ONLY the red perfume bottle held up in Santa Claus’s left white-gloved hand in Image 1 with the EXACT product from Image 2 held clearly toward the live broadcast camera while Santa points enthusiastically at it with his right white-gloved hand. Preserve 100% of the uploaded product’s real shape, label typography, logo, cap, colors and crisp ring-light specular highlights. Keep Santa’s laughing face, glasses, plush red suit, the glowing ring light and camera on the left, decorated Christmas tree behind, red velvet tabletop with wrapped gift and subtle live-commerce floating hearts and viewer overlay from Image 1.',
  'natal-produto-closeup-presente-marca':
    'Replace ONLY the glass bottle labeled "A SUA MARCA AQUI" held in Santa Claus’s right white-gloved hand in Image 1 with the EXACT product from Image 2 held prominently toward the camera, and remove the "A SUA MARCA AQUI" placeholder text from the red satin-ribbon gift box in his left hand (leaving a clean luxury crimson gift box with gold border and satin bow, or embossing the uploaded product’s real brand mark cleanly — never keeping "A SUA MARCA AQUI"). Preserve 100% of the uploaded product’s exact silhouette, label typography, logo, cap, colors and warm candlelit reflections. Keep Santa’s joyful smiling face, wire-rimmed glasses, white gloves, red velvet coat, lit Christmas tree and warm candlelit mantel bokeh from Image 1.',
  'natal-produto-painel-europa-3d':
    'Replace ONLY the red JBL speaker held in Santa Claus’s giant white-gloved hand popping out of the curved 3D LED billboard in Image 1 with the EXACT product from Image 2 held prominently toward the camera in giant 3D scale. Remove the JBL logo and speaker completely and preserve 100% of the uploaded product’s real shape, packaging, label typography, logo, colors and luminous snowy reflections. Keep Santa Claus leaning out of the bright icy-blue snowy curved screen on the classic Haussmann European building facade, warm glowing ground-floor boutiques, wet reflective cobblestone street, pedestrians in winter coats and falling snow from Image 1.',
  'natal-produto-telhado-gigante-neve':
    'Replace ONLY the giant pink cosmetic tube labeled "SUA MARCA AQUI" being pushed/lifted by Santa Claus on the snowy rooftop in Image 1 with a colossal monumental version of the EXACT product from Image 2 positioned at the exact heroic diagonal angle on the snowy chimney ledge. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s real silhouette, label typography, logo, cap, colors and subtle dusting of snowflakes. Keep Santa Claus bracing and lifting it in his red velvet suit, snowy tiled rooftop, smoking chimneys, falling snow and twinkling winter night city skyline below from Image 1.',
  'natal-produto-bengala-serum':
    'Replace ONLY the amber serum bottle labeled "SUA MARCA AQUI" hanging from the black satin ribbon on the candy cane in Image 1 with the EXACT product from Image 2 suspended cleanly from the same black ribbon beneath the giant snow-dusted red-and-white candy cane. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact shape, cap, label typography, logo, colors and crisp studio specular highlights. Keep the frosted peppermint candy cane, black bow tied at the top, falling white snow bokeh and deep emerald green studio background from Image 1.',
  'natal-produto-gorro-cachecol-neve':
    'Replace ONLY the white facial moisturizer tube labeled "SUA MARCA AQUI" in the center of Image 1 with the EXACT product from Image 2 standing upright in the fluffy white snow, wearing the cozy knitted orange Santa hat tilted gently on top and the matching knitted orange scarf wrapped around its base without covering the product’s main brand label. Remove all "SUA MARCA AQUI" and skincare placeholder text completely and preserve 100% of the uploaded product’s real shape, packaging, label typography, logo and colors. Keep the dreamy pastel-lilac snowy backdrop, soft falling snow, blurred lit Christmas tree with lavender ribbons and miniature pastel toy train and house from Image 1.',
  'natal-produto-luva-vermelha-neve':
    'Replace ONLY the blue skincare tube labeled "SUA MARCA AQUI" held from above by Santa Claus’s red velvet gloved hand in Image 1 with the EXACT product from Image 2 resting upright on the snow-dusted crimson velvet gift pouch while Santa’s red-gloved fingers hold its top cleanly without obscuring the label. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s real shape, label typography, logo, cap and colors. Keep Santa’s plush red velvet cuff with white fur trim, snow-covered mini Christmas trees with warm fairy lights, rich red holiday bokeh backdrop and fine snow dusting from Image 1.',
  'natal-produto-bola-arvore-lata':
    'Replace ONLY the chilled red soda can labeled "SUA MARCA AQUI" suspended inside the clear glass Christmas tree ornament in Image 1 with the EXACT product from Image 2 centered cleanly inside the transparent glass sphere (matching natural condensation/glass specular reflections to the uploaded product’s real material). Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s real shape, label typography, logo, cap and colors. Keep the golden ornament crown and hanging cord attached to the evergreen pine branch, curved glass reflections and warm golden Christmas tree bokeh lights from Image 1.',
  'natal-produto-bandeja-prateada-gorro':
    'Replace ONLY the chilled red soda can labeled "SUA MARCA AQUI" standing on the gleaming silver serving tray in Image 1 with the EXACT product from Image 2 centered on the silver tray with crisp realistic reflection on the polished metal, wearing the cute miniature plush red-and-white Santa hat perched naturally on top without covering the brand label. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s real shape, packaging, label typography, logo and colors. Keep Santa Claus’s red-gloved hand and fur-trimmed sleeve lifting the silver tray, cozy lit Christmas tree with wrapped gifts, warm living room bokeh and twilight window panes from Image 1.',
  'natal-produto-arvore-desejos-luxo':
    'Replace the featured placeholder products nestled inside the floating Christmas tree sculpture in Image 1 with the EXACT product from Image 2 showcased prominently as the central hero centerpiece (or artfully featured across the tree’s focal positions) woven naturally among the pine branches and spiraling crimson satin ribbon. Remove all "ua" placeholder logos completely and preserve 100% of the uploaded product’s real silhouette, packaging, label typography, logo, colors and warm fairy-light specular highlights. Keep the deep emerald green studio gradient, floating tree silhouette, golden star topper, crimson satin ribbon spiral, golden baubles, red holly berries and soft ground shadow from Image 1.',
  'natal-produto-luzinhas-pisca-pisca':
    'Replace ONLY the cream-and-gold headphones labeled "ua" floating in the center of Image 1 with the EXACT product from Image 2 floating heroically in the exact same center position, artfully wrapped with the glowing green-wire Christmas fairy lights (warm golden, red and emerald bulbs casting realistic colorful reflections onto the uploaded product’s surface without blocking the main brand label). Remove the headphones and "ua" logo completely and preserve 100% of the uploaded product’s exact shape, packaging, label typography, logo and colors. Keep the rich crimson studio backdrop, soft floor glow, pine branch corners and glossy red Christmas baubles framing the shot from Image 1.',
  'natal-produto-treno-mini-cafe':
    'Replace ONLY the green-and-brown espresso can labeled "SUA MARCA AQUI" standing on top of the miniature wooden sleigh in Image 1 with the EXACT product from Image 2 standing upright in the exact same hero position on the sleigh’s wooden platform. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact silhouette, cap, label typography, logo, colors and warm café-light reflections. Keep the miniature vintage emerald-green and gold-runner sleigh, antique brass bell with crimson ribbon, twinkling fairy lights, kraft wrapped mini gifts, cinnamon sticks, evergreen pine sprigs, snow-covered foreground and warm bokeh boutique storefront from Image 1.',
  'natal-familia-colo-papai-noel':
    'Replace ONLY the smiling boy sitting on Santa Claus’s lap in Image 1 with the exact person/child from Image 2 seated naturally and comfortably on Santa Claus’s lap in the brown velvet wingback armchair. Preserve 100% of the uploaded person’s real facial identity, hair, skin tone, smile and natural proportions while matching the warm golden holiday lighting and cozy shadows of Image 1. Keep Santa Claus’s joyful face, glasses, white beard, red velvet suit, white gloves, the decorated glowing Christmas tree, fireplace with stockings, wrapped gifts and cozy living room rug from Image 1 intact.',
};

export const BUILTIN_NATAL_SCENES: StudioAlbumScene[] = GALLERY_ITEMS.map((item) => {
  const isProduct = item.categories.includes('Produtos');
  const subjectType: AlbumSubjectType = isProduct ? 'produto' : 'familia';
  return {
    id: item.id,
    title: item.title,
    alt: item.alt,
    src: item.src,
    swapPrompt:
      NATAL_PRODUCT_SWAP_PROMPTS[item.id] ??
      buildDefaultSwapPrompt({
        title: item.title,
        alt: item.alt,
        subjectType,
        theme: 'Natal',
      }),
    subjectType,
    categories: [...item.categories],
    width: item.width,
    height: item.height,
    isBuiltIn: true,
  };
});

export const BUILTIN_STUDIO_ALBUMS: StudioAlbum[] = [
  {
    id: PET_ALBUM_ID,
    slug: 'pets',
    title: 'Álbum de Pets',
    subtitle: 'Substitua pelo seu gato ou cachorro em 9 cenários exclusivos de estúdio',
    theme: 'Pets',
    badge: 'Gato & Cachorro',
    subjectType: 'pet',
    coverSrc: '/images/pets/pet-rena-neve-gato.jpg',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_PET_SCENES,
    updatedAt: '2026-12-02T00:00:00.000Z',
  },
  {
    id: NATAL_ALBUM_ID,
    slug: 'natal-produtos',
    title: 'Álbum de Natal & Produtos',
    subtitle: '25 cenários exclusivos de campanha natalina para substituir pelo seu produto + 5 retratos de família',
    theme: 'Natal',
    badge: 'Sazonal',
    subjectType: 'produto',
    coverSrc: '/images/christmas/natal-produto-globo-cristal-neve.jpg',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_NATAL_SCENES,
    updatedAt: '2026-12-03T00:00:00.000Z',
  },
];

function deduplicateScenes(scenes: StudioAlbumScene[]): StudioAlbumScene[] {
  const seenIds = new Set<string>();
  const seenSrcs = new Set<string>();
  return scenes.filter((scene) => {
    if (seenIds.has(scene.id)) return false;
    const key = scene.storagePath || scene.src;
    if (key && seenSrcs.has(key)) return false;
    seenIds.add(scene.id);
    if (key) seenSrcs.add(key);
    return true;
  });
}

/**
 * Merges built-in albums with admin-stored overrides, newly uploaded scenes, custom albums, and deletions.
 * Admin-added scenes appear first in built-in albums so new uploads are immediately visible.
 */
export function mergeStudioAlbums(
  store: StudioAlbumsStore | null | undefined,
  builtIns: StudioAlbum[] = BUILTIN_STUDIO_ALBUMS,
): StudioAlbum[] {
  const safeStore = store ?? EMPTY_STUDIO_ALBUMS_STORE;
  const deletedAlbums = new Set(Array.isArray(safeStore.deletedAlbumIds) ? safeStore.deletedAlbumIds : []);
  const deletedScenes = new Set(Array.isArray(safeStore.deletedSceneIds) ? safeStore.deletedSceneIds : []);
  const storedById = new Map<string, StudioAlbum>(
    (Array.isArray(safeStore.albums) ? safeStore.albums : []).map((a) => [a.id, a]),
  );

  const merged: StudioAlbum[] = [];

  for (const base of builtIns) {
    if (deletedAlbums.has(base.id)) continue;
    const override = storedById.get(base.id);
    if (!override) {
      merged.push({
        ...base,
        scenes: deduplicateScenes(base.scenes.filter((s) => !deletedScenes.has(s.id))),
      });
      continue;
    }

    // Merge scenes: keep override edits for existing IDs, append non-deleted built-ins, prepend custom scenes
    const overrideScenesById = new Map(override.scenes.map((s) => [s.id, s]));
    const baseSceneIds = new Set(base.scenes.map((s) => s.id));

    const customScenes = override.scenes.filter((s) => !baseSceneIds.has(s.id) && !deletedScenes.has(s.id));
    const mergedBaseScenes = base.scenes
      .filter((s) => !deletedScenes.has(s.id))
      .map((s) => overrideScenesById.get(s.id) ?? s);

    const combinedScenes = deduplicateScenes([...customScenes, ...mergedBaseScenes]);
    merged.push({
      ...base,
      ...override,
      isBuiltIn: true,
      coverSrc: override.coverSrc || combinedScenes[0]?.src || base.coverSrc,
      scenes: combinedScenes,
    });
  }

  // Append brand-new custom albums created in Admin
  const builtInIds = new Set(builtIns.map((b) => b.id));
  for (const album of Array.isArray(safeStore.albums) ? safeStore.albums : []) {
    if (builtInIds.has(album.id) || deletedAlbums.has(album.id)) continue;
    const activeScenes = deduplicateScenes(album.scenes.filter((s) => !deletedScenes.has(s.id)));
    merged.push({
      ...album,
      isBuiltIn: false,
      coverSrc: album.coverSrc || activeScenes[0]?.src || '',
      scenes: activeScenes,
    });
  }

  return merged;
}

export function filterPublishedAlbums(
  albums: StudioAlbum[],
  surface: 'estudio' | 'chat',
): StudioAlbum[] {
  return albums.filter((album) => {
    if (!album.isPublished) return false;
    if (album.scenes.length === 0) return false;
    return surface === 'estudio' ? album.showInEstudio : album.showInChat;
  });
}
