import { GALLERY_ITEMS } from '@/lib/studio-content';

export type AlbumSubjectType = 'pet' | 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe';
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

  if (input.subjectType === 'mulher') {
    return [
      `Replace ONLY the woman in Image 1 with the EXACT woman from Image 2 inside this scene: ${sceneContext}${themeLabel}.`,
      'Strictly preserve her recognizable identity, facial structure, age, skin tone, eyes, natural skin microdetail, hairstyle and expression while keeping the exact wardrobe, pose, lighting, props and editorial composition of Image 1.',
    ].join(' ');
  }

  if (input.subjectType === 'homem') {
    return [
      `Replace ONLY the man in Image 1 with the EXACT man from Image 2 inside this scene: ${sceneContext}${themeLabel}.`,
      'Strictly preserve his recognizable identity, facial structure, age, skin tone, eyes, beard/stubble (if any), natural skin microdetail, hairstyle and expression while keeping the exact wardrobe, pose, lighting, props and editorial composition of Image 1.',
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
  {
    id: 'pet-bola-dourada-cachorro',
    title: 'Bola Dourada na Árvore · Selfie Pet',
    alt: 'Pet sorridente usando suéter vermelho natalino visto dentro de uma bola de Natal dourada pendurada com laço de veludo vermelho na árvore iluminada.',
    src: '/images/pets/pet-bola-dourada-cachorro.png',
    swapPrompt:
      'Replace ONLY the black-and-white dog inside the golden Christmas tree ornament in Image 1 with the exact pet (dog or cat) from Image 2 wearing the red Nordic knit holiday sweater with a joyful expression inside the reflective golden glass bauble. Preserve 100% of the uploaded pet’s real species, breed, coat colors, markings, eyes and expression. Keep the golden bauble rim, crimson velvet bow with gold trim, evergreen pine branches and warm golden bokeh lights from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-treno-neve-noturna',
    title: 'Rua Nevada & Trenó de Madeira',
    alt: 'Cachorro sentado na neve sob postes de luz dourados em rua europeia à noite ao lado de um trenó de madeira vintage.',
    src: '/images/pets/pet-dog-treno-neve-noturna.jpg',
    swapPrompt:
      'Replace ONLY the Dalmatian dog sitting in Image 1 with the exact pet (dog or cat) from Image 2, seated gracefully in the snow beside the vintage wooden sled looking slightly to the side. Preserve 100% of the uploaded pet’s real species, breed, coat colors, markings, ear shape, eyes and posture. Keep the atmospheric cobblestone winter street, glowing warm vintage streetlamps, gently falling snowflakes and cinematic golden night lighting of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Editorial'],
    width: 544,
    height: 745,
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-bola-cristal-laco',
    title: 'Bola de Cristal na Árvore · Laço Pérolas',
    alt: 'Cachorrinho dentro de uma bola transparente de vidro cheia de neve com laço champagne de cetim e pérolas pendurada na árvore de Natal.',
    src: '/images/pets/pet-dog-bola-cristal-laco.jpg',
    swapPrompt:
      'Replace ONLY the brown poodle puppy sitting inside the clear glass Christmas bauble in Image 1 with the exact pet (dog or cat) from Image 2, seated adorably in the fluffy white snow inside the transparent crystal ornament. Preserve 100% of the uploaded pet’s real species, breed, coat colors, fur texture, eyes and charming head tilt. Keep the champagne satin bow with pearl cluster on top, sparkling reflections on the curved glass sphere, evergreen branches, golden ornaments and warm fairy lights of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Luxo'],
    width: 511,
    height: 740,
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-treno-veludo-lareira',
    title: 'Trenó de Veludo Vermelho · Lareira',
    alt: 'Cachorro apoiado em um mini trenó de veludo vermelho bordado com flocos de neve dourados e borda de pelúcia diante da lareira e árvore.',
    src: '/images/pets/pet-dog-treno-veludo-lareira.jpg',
    swapPrompt:
      'Replace ONLY the French Bulldog sitting inside the red velvet miniature sleigh in Image 1 with the exact pet (dog or cat) from Image 2, resting its front paws over the plush cream fur rim of the sleigh looking confidently at the camera. Preserve 100% of the uploaded pet’s real species, breed, coat colors, markings, ears and facial identity. Keep the crimson velvet sleigh with embroidered gold snowflakes and curved brass runners, glowing fireplace on the left, teddy bear in Santa hat and warm Christmas tree bokeh of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Luxo'],
    width: 576,
    height: 768,
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-colo-grinch-ny',
    title: 'No Colo do Grinch em Nova York',
    alt: 'Cachorro no colo do Grinch vestido de Papai Noel no meio de uma avenida de Nova York decorada para o Natal com táxis amarelos.',
    src: '/images/pets/pet-dog-colo-grinch-ny.jpg',
    swapPrompt:
      'Replace ONLY the cream Pomeranian dog held in the Grinch’s arms in Image 1 with the exact pet (dog or cat) from Image 2, held comfortably and realistically in the green furry arms of the Grinch wearing a Santa suit. Preserve 100% of the uploaded pet’s real species, breed, coat colors, markings, paws, eyes and alert expression. Keep the Grinch’s mischievous green face and Santa costume, the bustling New York City winter avenue, yellow taxis, holiday garlands on buildings and overcast street photography realism of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Divertido'],
    width: 531,
    height: 798,
    isBuiltIn: true,
  },
  {
    id: 'pet-cat-laco-rosa-guizos',
    title: 'Laço de Cetim Rosa & Guizos Dourados',
    alt: 'Pet peludo sentado sobre tapete branco fofo usando laço grande de cetim rosa com folhas de azevinho e guizos dourados diante da árvore.',
    src: '/images/pets/pet-cat-laco-rosa-guizos.jpg',
    swapPrompt:
      'Replace ONLY the fluffy grey Persian cat in Image 1 with the exact pet (cat or dog) from Image 2, sitting upright on the plush white fur rug wearing the oversized pastel pink satin ribbon bow adorned with green holly leaves, red berries and two shiny golden jingle bells around its neck. Preserve 100% of the uploaded pet’s real species, breed, coat colors, fur texture, eyes and authentic expression. Keep the soft blush-pink and gold decorated Christmas tree, wrapped pastel gifts and creamy studio bokeh of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'cat',
    categories: ['Pets', 'Natal', 'Luxo'],
    width: 506,
    height: 757,
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-oculos-vermelho-presente',
    title: 'Óculos Vermelho & Presente Dourado',
    alt: 'Cachorro charmoso usando óculos de armação vermelha e gorro de Papai Noel ao lado de uma caixinha de presente dourada com laço vermelho.',
    src: '/images/pets/pet-dog-oculos-vermelho-presente.jpg',
    swapPrompt:
      'Replace ONLY the fluffy cream Pomeranian in Image 1 with the exact pet (dog or cat) from Image 2, seated facing the camera wearing the stylish red-framed glasses perched naturally on its snout and the fluffy red-and-white Santa hat tilted over one ear. Preserve 100% of the uploaded pet’s real species, breed, coat colors, fur texture, eyes and adorable expression. Keep the glittering gold gift box with glossy crimson bow in the foreground, soft studio floor and dreamy warm golden bokeh lights of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Estúdio'],
    width: 572,
    height: 700,
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-trico-vermelho-bolas',
    title: 'Gorro & Cachecol de Tricô Vermelho',
    alt: 'Cachorro usando gorro e cachecol de tricô vermelho artesanal sentado atrás de bolas de Natal vermelhas e douradas diante da lareira e árvore.',
    src: '/images/pets/pet-dog-trico-vermelho-bolas.jpg',
    swapPrompt:
      'Replace ONLY the fawn French Bulldog in Image 1 with the exact pet (dog or cat) from Image 2, seated upright wearing the chunky red hand-knitted Santa beanie with pom-pom and matching red knitted scarf wrapped cozily around its neck. Preserve 100% of the uploaded pet’s real species, breed, coat colors, markings, ears, eyes and expressive face. Keep the ornate red and gold Christmas baubles arranged in the foreground, warm flickering fireplace glow on the right and lit Christmas tree bokeh on the left of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Editorial'],
    width: 557,
    height: 805,
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-brinde-oculos-escuros',
    title: 'Brinde VIP · Óculos Escuros & Noel',
    alt: 'Cachorro estiloso vestido de Papai Noel com óculos escuros redondos brindando com uma taça vermelha ao lado de velas e champanhe na neve.',
    src: '/images/pets/pet-dog-brinde-oculos-escuros.jpg',
    swapPrompt:
      'Replace ONLY the French Bulldog dressed as Santa Claus in Image 1 with the exact pet (dog or cat) from Image 2, wearing the plush red velvet Santa coat with black belt, Santa hat and cool round black sunglasses while resting one paw on the wooden bar and holding the stemmed glass with sparkling red holiday drink. Preserve 100% of the uploaded pet’s real species, breed, coat colors, markings, ears and cool confident attitude. Keep the glowing pillar candles, champagne bottle, falling snow and lit Christmas tree bokeh of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Divertido'],
    width: 562,
    height: 756,
    isBuiltIn: true,
  },
  {
    id: 'pet-dog-coracao-bengalas',
    title: 'Coração de Bengalas Doces · Close-Up',
    alt: 'Close-up apaixonante do rostinho do cachorro enquadrado no centro de duas bengalas doces formando um coração em primeiro plano.',
    src: '/images/pets/pet-dog-coracao-bengalas.jpg',
    swapPrompt:
      'Replace ONLY the cream Pomeranian dog face in Image 1 with the exact pet (dog or cat) from Image 2, framed in an intimate macro close-up looking directly into the lens through the heart shape formed by two out-of-focus red-and-white striped candy canes in the foreground. Preserve 100% of the uploaded pet’s real species, breed, eye detail, nose texture, whiskers, coat colors and sweet expression. Keep the exact soft foreground candy-cane heart framing, shallow depth of field and crisp studio focus on the pet’s eyes from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Criativo'],
    width: 560,
    height: 713,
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

export const BUILTIN_NATAL_PERSON_SCENES: StudioAlbumScene[] = [
  {
    id: 'natal-mulher-presentes-vermelho',
    title: 'Editorial Vermelho · Pilha de Presentes',
    alt: 'Mulher caminhando em estúdio vermelho natalino segurando pilha de presentes com laço de cetim e cercada por bolas de Natal gigantes.',
    src: '/images/christmas/natal-mulher-presentes-vermelho.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the exact walking pose holding the stacked cream gift boxes tied with crimson satin ribbon, wearing the crisp white blouse, red-and-cream striped trousers and nude heels. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the vibrant crimson studio backdrop, giant red, gold glitter and pearl Christmas ornaments and dramatic studio lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-poltrona-verde',
    title: 'Editorial Esmeralda · Poltrona de Veludo',
    alt: 'Mulher sentada em poltrona verde esmeralda com look natalino listrado e bolas gigantes pérola e veludo vermelho.',
    src: '/images/christmas/natal-mulher-poltrona-verde.jpg',
    swapPrompt:
      'Replace ONLY the woman seated in the emerald velvet armchair in Image 1 with the EXACT woman from Image 2, preserving the confident seated pose, white shirt under red-and-white striped corset jumpsuit and nude heels. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the deep emerald green studio background, giant red velvet ornament behind the chair, glossy pearl ornaments on the floor and rich editorial portrait lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-miniaturas-arvore',
    title: 'Magia de Natal · Miniaturas na Árvore',
    alt: 'Mulher sentada no tapete com gorro de Papai Noel e suéter vermelho cercada por miniaturas mágicas dela mesma decorando a árvore e presentes.',
    src: '/images/christmas/natal-mulher-miniaturas-arvore.jpg',
    swapPrompt:
      'Replace the central woman in Image 1 AND adapt the surrounding adorable miniature figurine versions of her to match the EXACT woman from Image 2 (preserving her real facial identity, hair color/style, skin tone and warm smile). Keep the cozy seated pose in red knit sweater, jeans, white sneakers and Santa hat in front of the glowing Christmas tree, fireplace with stockings, wrapped gifts and warm golden holiday lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-grade-16-poses',
    title: 'Mosaico 16 Poses Natalinas',
    alt: 'Grade 4x4 com 16 retratos natalinos da mesma mulher usando suéter verde escuro com caneca, presentes, biscoito, guirlanda, luzes e neve.',
    src: '/images/christmas/natal-mulher-grade-16-poses.jpg',
    swapPrompt:
      'Replace the woman in ALL 16 panels of the 4x4 Christmas portrait grid in Image 1 with the EXACT same woman from Image 2, maintaining strict facial identity consistency across every single panel while keeping each panel’s exact festive prop and pose (Santa hat, wrapped gift, hot cocoa mug, sunglasses, mini tree, reindeer antlers, gingerbread cookie, vinyl record, wreath, fairy lights, plaid scarf, vintage camera, gold ornament, stacked gifts, candy cane and falling snow). Keep the dark forest-green knit sweater and clean white grid dividers of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-vestido-vermelho-brinde',
    title: 'Brinde de Natal · Vestido Vermelho',
    alt: 'Mulher de vestido longo vermelho sentada no tapete segurando taça de champanhe ao lado da árvore de Natal iluminada, presentes e lareira acesa.',
    src: '/images/christmas/natal-mulher-vestido-vermelho-brinde.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the exact seated pose on the plush cream rug wearing the flowing off-the-shoulder crimson evening gown and holding the champagne flute. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the glowing decorated Christmas tree, wrapped red and gold gifts, warm crackling fireplace with stockings and cozy golden holiday lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-bola-gigante-casaco',
    title: 'Bola de Natal Gigante · Luxo Inverno',
    alt: 'Mulher sentada dentro de uma bola de Natal iluminada gigante usando casaco bege de pele shearling e botas marrom escuro em cenário nevado.',
    src: '/images/christmas/natal-mulher-bola-gigante-casaco.jpg',
    swapPrompt:
      'Replace ONLY the woman seated inside the giant glowing glass Christmas ornament in Image 1 with the EXACT woman from Image 2, keeping the cozy seated pose wearing the cream shearling-lined camel coat, cream knit outfit, dark brown knee-high boots and brown gloves. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the giant illuminated ornament frame, crimson velvet bow at the top, snowy pine branches, glowing vintage lanterns, miniature holiday village and warm golden sparkles of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-trem-expresso-polar',
    title: 'Expresso Natalino · Janela do Trem',
    alt: 'Mulher de casaco bordô de pele e luvas apoiada na janela de um trem natalino iluminado viajando pela neve noturna.',
    src: '/images/christmas/natal-mulher-trem-expresso-polar.jpg',
    swapPrompt:
      'Replace ONLY the woman leaning out of the vintage Christmas train window in Image 1 with the EXACT woman from Image 2, keeping the poised leaning pose wearing the rich burgundy faux-fur coat, turtleneck, dark burgundy leather gloves and gold stud earrings. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, soft smile and flowing hair. Keep the glowing vintage crimson and gold train, snowy pine forest outside, falling snow, crimson velvet bow and warm interior carriage glow of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-close-gorro-bokeh',
    title: 'Close-up Clássico · Gorro & Bokeh',
    alt: 'Retrato close-up de mulher olhando por cima do ombro com sorriso radiante, gorro clássico de Papai Noel e árvore iluminada em bokeh dourado.',
    src: '/images/christmas/natal-mulher-close-gorro-bokeh.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the over-the-shoulder portrait pose, warm radiant smile, black top, burgundy choker and plush red-and-white Santa hat. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the dreamy warm golden Christmas tree bokeh background and soft cinematic 85mm portrait lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-flatlay-bolas-branco',
    title: 'Retrato Aéreo · Bolas de Natal',
    alt: 'Retrato visto de cima de mulher deitada em tapete branco fofo com suéter branco segurando bola vermelha dourada cercada por enfeites natalinos.',
    src: '/images/christmas/natal-mulher-flatlay-bolas-branco.jpg',
    swapPrompt:
      'Replace ONLY the woman lying on the fluffy white faux-fur rug in Image 1 with the EXACT woman from Image 2, keeping the top-down flat-lay portrait pose, cozy white ribbed knit sweater and hand gently holding the ornate red-and-gold Christmas bauble near her shoulder. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and flowing hair spread softly on the white fur. Keep the arranged glossy red, gold and champagne Christmas ornaments, pine sprigs and crisp bright overhead studio lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-cartao-neve-vinho',
    title: 'Cartão de Natal · Neve & Casaco Vinho',
    alt: 'Cartão natalino elegante com moldura dourada, mulher de casaco vinho em meio a flocos de neve suaves e lampião iluminado ao fundo.',
    src: '/images/christmas/natal-mulher-cartao-neve-vinho.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the close-up festive winter portrait wearing the deep burgundy coat, matching turtleneck and delicate gold geometric earrings. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm smile and hair dusted with delicate snowflakes. Keep the glowing vintage street lantern, snow-covered pine branches, ornate golden corner borders and warm holiday card lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-bolas-vermelhas-sorriso',
    title: 'Sorriso Natalino · Bolas Vermelhas',
    alt: 'Mulher sorrindo com suéter branco de tricô nórdico segurando duas bolas vermelhas brilhantes em frente à árvore de Natal e lareira.',
    src: '/images/christmas/natal-mulher-bolas-vermelhas-sorriso.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman in Image 1 with the EXACT woman from Image 2, keeping the joyful candid pose wearing the cream Fair Isle Nordic knit sweater and playfully holding two glossy red Christmas ornaments near her face. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, bright smile and hairstyle. Keep the decorated Christmas tree with warm lights, white fireplace mantle and soft cozy living room background of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-caneca-lareira-vermelho',
    title: 'Aconchego na Lareira · Suéter Vermelho',
    alt: 'Mulher de suéter vermelho sentada no tapete macio segurando caneca branca quente entre a árvore de Natal iluminada e a lareira acesa.',
    src: '/images/christmas/natal-mulher-caneca-lareira-vermelho.jpg',
    swapPrompt:
      'Replace ONLY the woman sitting on the cozy cream rug in Image 1 with the EXACT woman from Image 2, keeping the relaxed seated pose wearing the chunky red knit sweater and dark lounge pants while holding the white ceramic mug with both hands. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, soft smile and hairstyle. Keep the glowing Christmas tree with red bows, wrapped gifts, roaring fireplace with stockings and warm holiday ambiance of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Aconchego'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-caneca-papai-noel-oculos',
    title: 'Chocolate Quente · Caneca Papai Noel',
    alt: 'Mulher usando gorro vermelho com laço, óculos e suéter nórdico mandando beijinho enquanto segura caneca do Papai Noel com marshmallows.',
    src: '/images/christmas/natal-mulher-caneca-papai-noel-oculos.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the playful kiss-face pose wearing the red-and-white Nordic knit sweater, fluffy Santa hat with red ribbon bow and optional stylish dark-rimmed glasses while holding the cute Santa-shaped mug filled with hot cocoa, mini marshmallows and a candy cane. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the sparkling decorated Christmas tree bokeh background and warm golden studio lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-biscoito-luzinhas',
    title: 'Luzinhas & Biscoito de Gengibre',
    alt: 'Mulher com cardigan creme tricotado segurando biscoito gingerbread perto do rosto e cordão de luzinhas douradas no colo em frente à árvore.',
    src: '/images/christmas/natal-mulher-biscoito-luzinhas.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the cozy seated pose wearing the chunky cream knit cardigan over a beige top, holding a cute gingerbread man cookie playfully near her cheek and cradling glowing warm fairy lights in her lap. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the tall glowing Christmas tree with golden lights behind her and intimate warm evening lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Aconchego'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-caixa-presente-duende',
    title: 'Surpresa na Caixa · Duende de Natal',
    alt: 'Mulher animada com braços abertos saindo de dentro de uma caixa de presente dourada gigante vestida de duende com arco de luzes na neve.',
    src: '/images/christmas/natal-mulher-caixa-presente-duende.jpg',
    swapPrompt:
      'Replace ONLY the joyful woman popping out of the giant golden gift box in Image 1 with the EXACT woman from Image 2, keeping the exuberant arms-wide-open celebration pose wearing the emerald-green velvet elf costume with red-and-white striped tights, green elf hat and gold belt. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, laughing smile and hairstyle. Keep the giant gold gift box with red satin ribbon, glowing circular fairy-light arch behind her, smiling gingerbread prop, snow-covered ground and twinkling holiday trees of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-enfeite-galho-arvore',
    title: 'Enfeite Vivo · Vestido Flor de Natal',
    alt: 'Versão miniatura encantada da mulher sentada em um galho nevado da árvore de Natal usando vestido de pétalas vermelhas poinsettia e salto dourado.',
    src: '/images/christmas/natal-mulher-enfeite-galho-arvore.jpg',
    swapPrompt:
      'Replace ONLY the miniature woman perched gracefully on the snow-dusted Christmas tree branch in Image 1 with the EXACT woman from Image 2, keeping the enchanting seated fairy-ornament pose wearing the couture red-and-gold poinsettia petal dress and gold heels with a delicate golden hanging loop above her head. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and flowing hair. Keep the frosted evergreen pine branch, red and gold Christmas baubles and dreamy warm golden bokeh lights of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-miniatura-na-mao',
    title: 'Miniatura Mágica na Palma da Mão',
    alt: 'Versão miniatura realista da mulher em pé na palma de uma mão humana segurando luzinhas cercada por mini árvore, lanternas e globo de neve.',
    src: '/images/christmas/natal-mulher-miniatura-na-mao.jpg',
    swapPrompt:
      'Replace ONLY the miniature woman standing in the open human palm in Image 1 with the EXACT woman from Image 2, keeping the adorable miniature full-body proportions wearing the cream cable-knit sweater, burgundy scarf, dark burgundy pants and brown boots while holding glowing fairy lights. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, realistic eyes and hairstyle. Keep the realistic human hand with red knit sleeve cuff, miniature glowing Christmas tree, vintage brass lanterns, snow globe, tiny wrapped gifts and warm wooden holiday table bokeh of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-clones-arvore-azul',
    title: 'Múltiplas Versões · Decorando a Árvore',
    alt: 'Cena criativa com várias versões da mesma mulher usando suéter azul natalino decorando a árvore, embrulhando presentes e abraçando uma capivara.',
    src: '/images/christmas/natal-mulher-clones-arvore-azul.jpg',
    swapPrompt:
      'Replace ALL six clone versions of the woman around the Christmas tree in Image 1 with the EXACT same woman from Image 2, maintaining strict facial identity and hairstyle consistency across every single pose (hanging blue ornament on ladder, sitting on branch, standing by tree, wrapping blue gift, wrapping red gift, and lying in front wearing a Santa hat cuddling the cute capybara). Keep the matching blue Nordic reindeer knit sweaters, dark jeans, glowing blue-and-gold decorated Christmas tree, cozy dark blue wall and warm holiday lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-estudio-esmeralda-preto',
    title: 'Editorial Esmeralda · Bolas Preto & Branco',
    alt: 'Mulher sorrindo sentada em cubo de veludo verde esmeralda com camisa creme e calça preta cercada por bolas gigantes pretas e brancas.',
    src: '/images/christmas/natal-mulher-estudio-esmeralda-preto.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman seated on the emerald velvet cube in Image 1 with the EXACT woman from Image 2, keeping the chic editorial seated pose wearing the ivory satin button-down shirt, tailored black trousers and black pointed heels. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm laugh and hairstyle. Keep the deep emerald green studio backdrop, oversized glossy black and matte white striped Christmas ornaments and refined editorial studio lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-cetim-vermelho-bola',
    title: 'Editorial Cetim Vermelho · Bola Gigante',
    alt: 'Mulher usando terninho de cetim vermelho apoiada em bola de Natal vermelha gigante em estúdio monocromático carmesim.',
    src: '/images/christmas/natal-mulher-cetim-vermelho-bola.jpg',
    swapPrompt:
      'Replace ONLY the woman lounging beside the giant glossy red Christmas ornament in Image 1 with the EXACT woman from Image 2, keeping the glamorous editorial pose wearing the crimson satin pantsuit, matching red slingback heels and delicate gold bracelets. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, radiant smile and hairstyle. Keep the monochrome crimson studio set, giant mirror-finish red ornament with gold cap, scattered small red baubles and crisp fashion magazine lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-luzinhas-escuro',
    title: 'Close Poético · Luzinhas Douradas',
    alt: 'Retrato íntimo de mulher em fundo escuro segurando um halo de luzinhas douradas perto do rosto.',
    src: '/images/christmas/natal-mulher-luzinhas-escuro.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the intimate artistic portrait pose gently holding the glowing strands of warm golden fairy lights framing her face while wearing the cozy dark patterned knit sweater. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the deep moody dark backdrop, warm amber fairy-light illumination across her face and hands, and shallow cinematic depth of field of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-globo-neve-mao',
    title: 'Globo de Neve · Gorro Vinho',
    alt: 'Mulher com gorro, cachecol e luvas vinho segurando um globo de neve iluminado com chalé nevado sob flocos de neve.',
    src: '/images/christmas/natal-mulher-globo-neve-mao.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the cozy winter close-up pose wearing the chunky burgundy knit beanie, matching burgundy scarf, mittens and cream shearling-lined coat while holding the glowing glass snow globe containing a tiny lit wooden cabin and snowy pines. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, soft smile and hair with delicate snowflakes. Keep the dreamy evening snowfall, warm glow from the snow globe and magical winter bokeh of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Aconchego'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-deitada-bolas-douradas',
    title: 'Retrato na Cama · Vestido & Bolas',
    alt: 'Mulher de vestido vermelho deitada sobre lençol branco segurando bola natalina vermelha dourada cercada por enfeites.',
    src: '/images/christmas/natal-mulher-deitada-bolas-douradas.jpg',
    swapPrompt:
      'Replace ONLY the woman lying on the white linen bedding in Image 1 with the EXACT woman from Image 2, keeping the graceful reclining portrait pose wearing the vibrant crimson dress and gently holding the ornate red-and-gold Christmas bauble near her chin. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the scattered matte and glossy red and gold Christmas ornaments on the crisp white pillows and soft natural editorial lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-dentro-globo-neve',
    title: 'Dentro do Globo de Neve · Mamãe Noel',
    alt: 'Mulher vestida de Mamãe Noel sentada dentro de um globo de neve brilhante com base vermelha Merry Christmas.',
    src: '/images/christmas/natal-mulher-dentro-globo-neve.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman seated inside the giant glowing glass snow globe in Image 1 with the EXACT woman from Image 2, keeping the charming cross-legged pose wearing the red velvet Mrs. Claus outfit with white fur trim, black belt, white gloves and red boots. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the crystal snow globe dome with swirling snowflakes, crimson base reading "MERRY CHRISTMAS" in gold letters, snowy cabin and glowing Christmas tree bokeh of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-pirulito-gorro-pompom',
    title: 'Doce Natal · Pirulito & Touca Pompom',
    alt: 'Mulher com touca vermelha de dois pompons e suéter nórdico segurando pirulito espiral rosa cobrindo um olho com biquinho divertido.',
    src: '/images/christmas/natal-mulher-pirulito-gorro-pompom.jpg',
    swapPrompt:
      'Replace ONLY the woman in Image 1 with the EXACT woman from Image 2, keeping the playful pose wearing the red knitted double-pom-pom beanie and cream-and-brown Nordic knit sweater, holding the pink-and-white swirl lollipop over one eye with a cute playful pout. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, visible eye and hairstyle. Keep the flocked white Christmas tree with red ornaments in soft background bokeh and bright clean studio lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-escada-arvore-grinch',
    title: 'Decorando a Árvore com o Grinch',
    alt: 'Mulher sorrindo na escada de madeira decorando a árvore de Natal enquanto o Grinch sentado no chão se enrola nas luzinhas.',
    src: '/images/christmas/natal-mulher-escada-arvore-grinch.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman standing on the wooden step ladder decorating the Christmas tree in Image 1 with the EXACT woman from Image 2, keeping the natural candid pose wearing the chunky cream cable-knit sweater, burgundy lounge pants and cream boots while hanging a glossy red ornament. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the hilarious furry green Grinch sitting on the floor in burgundy pajamas tangled in glowing fairy lights, the tall decorated Christmas tree and snowy bright windows of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-bem-vindo-dezembro',
    title: 'Bem-Vindo Dezembro · Trono Dourado',
    alt: 'Mulher vestida de Mamãe Noel sentada em trono vermelho e dourado cercada por luzes brilhantes e texto Bem Vindo Dezembro.',
    src: '/images/christmas/natal-mulher-bem-vindo-dezembro.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman seated on the ornate gold-and-red velvet throne in Image 1 with the EXACT woman from Image 2, keeping the regal holiday pose wearing the crimson velvet Mrs. Claus gown with white fur collar and cuffs, black belt and red-and-white Santa hat. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, radiant smile and hairstyle. Keep the glowing "Bem Vindo DEZEMBRO" golden header typography, sparkling golden light halo, tall Christmas tree and gold-wrapped gifts of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-hohoho-glitter',
    title: 'HO HO HO · Glitter & Gorro',
    alt: 'Mulher sorrindo com gorro de Papai Noel segurando letras grandes com glitter formando HO HO HO em frente à árvore iluminada.',
    src: '/images/christmas/natal-mulher-hohoho-glitter.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman peeking through the giant glittery "HO HO HO" letters in Image 1 with the EXACT woman from Image 2, keeping the joyful festive pose wearing the plush red-and-white Santa hat while holding the oversized red, green and silver glitter "HO HO HO" letters. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the glowing decorated Christmas tree bokeh background and warm festive portrait lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-pug-caixa-presente',
    title: 'Natal com Pet · Pug na Caixa de Presente',
    alt: 'Mulher sorrindo com laço vermelho no cabelo e suéter creme olhando carinhosamente para um pug fofo dentro de uma caixa de presente dourada.',
    src: '/images/christmas/natal-mulher-pug-caixa-presente.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman kneeling beside the golden gift box in Image 1 with the EXACT woman from Image 2, keeping the tender holiday pose wearing the cozy cream ribbed knit sweater, beige pants and red velvet ribbon tied in her hair while smiling affectionately at the adorable pug puppy. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the cute pug wearing a red plaid bandana sitting inside the golden gift box, glowing golden Christmas tree with champagne bows and warm cozy lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Aconchego'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-oculos-cetim-bola',
    title: 'Editorial Cetim · Cachos & Óculos',
    alt: 'Mulher de cabelos cacheados e óculos usando terninho cetim bordô apoiada em bola de Natal vermelha gigante.',
    src: '/images/christmas/natal-mulher-oculos-cetim-bola.jpg',
    swapPrompt:
      'Replace ONLY the woman lounging beside the giant glossy red Christmas ornament in Image 1 with the EXACT woman from Image 2, keeping the poised seated editorial pose wearing the deep burgundy satin blazer suit and heels (keep or omit glasses strictly matching Image 2). Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Cleanly remove the placeholder text "COLOQUE A SUA MARCA AQUI" from the red ornament so it looks pure glossy crimson. Keep the monochrome red studio backdrop and dramatic lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-cachos-pilha-presentes',
    title: 'Editorial Vermelho · Cachos & Presentes',
    alt: 'Mulher sorrindo com camisa off-white e calça listrada vermelha e branca segurando pilha de presentes com laço vermelho.',
    src: '/images/christmas/natal-mulher-cachos-pilha-presentes.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman holding the stacked cream gift boxes in Image 1 with the EXACT woman from Image 2, keeping the joyful standing pose wearing the ivory satin button-down blouse and red-and-cream striped trousers while holding the three stacked gift boxes tied with crimson satin ribbon. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the deep crimson studio backdrop, giant gold glitter and glossy red ornaments and editorial lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-presente-veludo-verde',
    title: 'Presente Veludo Verde · Laço Dourado',
    alt: 'Mulher usando conjunto listrado off-white apoiada em caixa de presente gigante de veludo verde com laço dourado em estúdio vinho.',
    src: '/images/christmas/natal-mulher-presente-veludo-verde.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman standing beside the oversized emerald velvet gift box in Image 1 with the EXACT woman from Image 2, keeping the relaxed poised pose wearing the chic ivory pinstripe shirt-and-trouser set with hands resting near the giant champagne-gold satin bow. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the deep burgundy studio backdrop, decorated Christmas tree with gold ribbons, dark green velvet gift box on red pedestal and warm studio lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-mulher-close-mini-presente',
    title: 'Close Divertido · Mini Presente no Olho',
    alt: 'Retrato close-up de mulher sorrindo de blusa cetim bordô segurando um mini presente verde com laço vermelho cobrindo um olho.',
    src: '/images/christmas/natal-mulher-close-mini-presente.jpg',
    swapPrompt:
      'Replace ONLY the smiling woman in Image 1 with the EXACT woman from Image 2, keeping the playful close-up editorial pose wearing the lustrous burgundy satin mock-neck top and gold hoop earrings while holding the miniature forest-green gift box with red satin ribbon playfully in front of one eye. Strictly preserve the uploaded woman’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, visible eye, radiant smile and hairstyle. Keep the rich crimson backdrop with blurred green and red ornaments and crisp fashion studio lighting of Image 1.',
    subjectType: 'mulher',
    categories: ['Mulher', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-enfeite-arvore',
    title: 'Enfeite Natalino na Árvore',
    alt: 'Homem transformado em enfeite natalino pendurado no galho da árvore com suéter de renas e luzes douradas ao fundo.',
    src: '/images/christmas/natal-homem-enfeite-arvore.png',
    swapPrompt:
      'Replace ONLY the man’s face/head on the hanging Christmas tree ornament figurine in Image 1 with the EXACT man from Image 2, strictly preserving his recognizable facial identity, facial structure, age, skin tone, eyes, hair, beard/stubble (if any) and warm smile. Keep the playful bobblehead ornament proportions, golden hanging loop attached to the evergreen pine branch, red reindeer knit sweater, khaki pants, white sneakers, sparkling red/gold baubles, plaid bow and warm golden bokeh lights of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-globo-neve',
    title: 'Globo de Neve Natalino',
    alt: 'Homem em miniatura dentro de um globo de neve iluminado com árvore de Natal, boneco de neve e presentes.',
    src: '/images/christmas/natal-homem-globo-neve.png',
    swapPrompt:
      'Replace ONLY the man inside the glass Christmas snow globe in Image 1 with the EXACT man from Image 2, strictly preserving his recognizable facial identity, facial structure, age, skin tone, eyes, hair, beard/stubble (if any) and joyful expression. Keep the red reindeer knit sweater, dark jeans, white sneakers, crystal snow globe dome with falling snowflakes, lit Christmas tree, cheerful snowman, wrapped red and gold gifts and festive pine-and-ribbon wooden base of Image 1 (replace or remove the engraved plaque name if the user specifies another name, otherwise keep clean festive gold plaque without invented text).',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Criativo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-selfie-grinch',
    title: 'Selfie Divertida · Modo Grinch',
    alt: 'Selfie natalina bem-humorada de homem com gorro vermelho Grinch Mode entre um cavalo e o Grinch em frente à árvore branca iluminada.',
    src: '/images/christmas/natal-homem-selfie-grinch.jpg',
    swapPrompt:
      'Replace ONLY the laughing man in the center of Image 1 with the EXACT man from Image 2, strictly preserving his recognizable facial identity, facial structure, age, skin tone, eyes, natural skin microdetail, teeth/smile and beard/stubble (if any). Keep the exact fun holiday selfie composition wearing the red "GRINCH MODE" beanie and cream sherpa hoodie with leather straps, flanked by the brown horse with tongue out on the left, the furry green Grinch in a cream hood on the right, and the glowing white Christmas tree behind them from Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-estudio-esmeralda',
    title: 'Editorial Esmeralda · Bolas Preto & Branco',
    alt: 'Homem sorrindo sentado em cubo de veludo verde esmeralda com camisa off-white de linho e calça preta cercado por bolas gigantes pretas e brancas.',
    src: '/images/christmas/natal-homem-estudio-esmeralda.jpg',
    swapPrompt:
      'Replace ONLY the smiling man seated on the emerald velvet cube in Image 1 with the EXACT man from Image 2, keeping the sharp menswear editorial pose wearing the crisp off-white linen button-down shirt with rolled sleeves, tailored black dress trousers, luxury watch and black leather loafers. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, beard/stubble (if any), natural skin microdetail, realistic eyes and hairstyle. Keep the deep emerald green studio backdrop, oversized glossy black and matte white striped Christmas ornaments and editorial studio lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-terno-vermelho-bola',
    title: 'Editorial Veludo Bordô · Bola Gigante',
    alt: 'Homem elegante usando terno de veludo bordô e gola alta preta apoiado na bola de Natal vermelha gigante em estúdio carmesim.',
    src: '/images/christmas/natal-homem-terno-vermelho-bola.jpg',
    swapPrompt:
      'Replace ONLY the stylish man lounging beside the giant glossy red Christmas ornament in Image 1 with the EXACT man from Image 2, keeping the confident menswear editorial pose wearing the tailored deep crimson/burgundy velvet blazer, black turtleneck, matching tailored burgundy trousers and polished black dress shoes. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, beard/stubble (if any), natural skin microdetail, realistic eyes and hairstyle. Keep the monochrome crimson studio set, giant mirror-finish red ornament with gold cap, scattered small red baubles and magazine lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-trem-expresso',
    title: 'Expresso Natalino · Janela do Trem',
    alt: 'Homem de sobretudo bordô de lã, gola alta e luvas de couro apoiado na janela de um trem natalino iluminado na neve noturna.',
    src: '/images/christmas/natal-homem-trem-expresso.jpg',
    swapPrompt:
      'Replace ONLY the man leaning out of the vintage Christmas train window in Image 1 with the EXACT man from Image 2, keeping the poised cinematic pose wearing the tailored dark burgundy wool overcoat, charcoal turtleneck and dark brown leather gloves. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, beard/stubble (if any), natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the glowing vintage crimson and gold train, snowy pine forest outside, falling snow, crimson velvet bow and warm interior carriage glow of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-brinde-lareira',
    title: 'Brinde de Natal · Blazer Veludo & Lareira',
    alt: 'Homem de blazer veludo bordô sentado no tapete segurando taça de champanhe ao lado da árvore de Natal iluminada e lareira acesa.',
    src: '/images/christmas/natal-homem-brinde-lareira.jpg',
    swapPrompt:
      'Replace ONLY the smiling man seated on the plush cream rug in Image 1 with the EXACT man from Image 2, keeping the relaxed holiday toast pose holding the champagne flute wearing the tailored deep burgundy velvet blazer, crisp white dress shirt and dark tailored trousers. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, beard/stubble (if any), natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the glowing decorated Christmas tree, wrapped red and gold gifts, warm crackling fireplace with stockings and golden holiday lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-close-gorro-bokeh',
    title: 'Close-up Clássico · Gorro & Bokeh',
    alt: 'Retrato close-up masculino com sorriso carismático, suéter preto e gorro clássico de Papai Noel em frente ao bokeh dourado.',
    src: '/images/christmas/natal-homem-close-gorro-bokeh.jpg',
    swapPrompt:
      'Replace ONLY the smiling man in Image 1 with the EXACT man from Image 2, keeping the warm close-up portrait pose wearing the black cashmere crewneck sweater and classic plush red-and-white Santa hat. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, beard/stubble (if any), natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the dreamy warm golden Christmas tree bokeh background and cinematic 85mm portrait lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-boneco-neve-alpes',
    title: 'Boneco de Neve nos Alpes · Cachecol Vermelho',
    alt: 'Homem sorridente de touca verde e jaqueta puffer bege colocando cachecol vermelho em um boneco de neve com chalés e montanhas nevadas ao fundo.',
    src: '/images/christmas/natal-homem-boneco-neve-alpes.jpg',
    swapPrompt:
      'Replace ONLY the smiling man putting the red knitted scarf on the snowman in Image 1 with the EXACT man from Image 2, keeping the outdoor winter pose wearing the dark green knit beanie, beige puffer jacket and black winter gloves. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, warm smile and hairstyle. Keep the cheerful snowman with carrot nose and red scarf, alpine wooden chalets, snow-covered mountains, pine trees and crisp winter sunlight of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-presente-papai-noel',
    title: 'Presente do Papai Noel · Rua Iluminada',
    alt: 'Homem sorrindo de jaqueta caramelo felpuda, protetor de ouvido e óculos escuros recebendo um presente vermelho com laço dourado do Papai Noel.',
    src: '/images/christmas/natal-homem-presente-papai-noel.jpg',
    swapPrompt:
      'Replace ONLY the smiling man on the left receiving the red Christmas gift box from Santa Claus in Image 1 with the EXACT man from Image 2, keeping the cheerful pose wearing the rust-orange shearling fleece jacket, beige knit sweater, cream winter gloves, beige earmuffs and dark sunglasses. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, warm smile and hairstyle. Keep Santa Claus on the right, the red gift box with gold ribbon, the giant glowing Christmas tree in the background and snowy European winter street of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-noel-estiloso-feira',
    title: 'Papai Noel Estiloso · Feira de Natal',
    alt: 'Homem de terno preto acendendo o pavio de uma bola natalina vermelha ao lado de um Papai Noel estiloso de terno de veludo vermelho e óculos redondos.',
    src: '/images/christmas/natal-homem-noel-estiloso-feira.jpg',
    swapPrompt:
      'Replace ONLY the man on the right in the all-black suit holding the red Christmas ornament and lighter in Image 1 with the EXACT man from Image 2, keeping the playful cinematic pose wearing the tailored black blazer, black dress shirt and black trousers. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the stylish bearded Santa Claus on the left in crimson velvet suit and round sunglasses, the glowing Christmas market stalls, falling snow and warm evening lights of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-cartao-feliz-natal',
    title: 'Cartão Feliz Natal · Suéter & Touca',
    alt: 'Homem de touca preta e suéter tricotado vermelho e creme escrevendo Feliz Natal com caneta tinteiro à luz de velas e bokeh natalino.',
    src: '/images/christmas/natal-homem-cartao-feliz-natal.jpg',
    swapPrompt:
      'Replace ONLY the man writing "FELIZ NATAL" on the cream card in Image 1 with the EXACT man from Image 2, keeping the focused cozy pose wearing the black knit beanie and chunky red-and-cream striped knit Christmas sweater while holding the black fountain pen. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail and realistic features. Keep the cream paper with "FELIZ NATAL" calligraphy, wooden table, gold ornament, glowing candle and warm Christmas tree bokeh of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-treno-grinch-rosa',
    title: 'Trenó na Neve com o Grinch · Jaqueta Rosa',
    alt: 'Homem gargalhando descendo a neve em um trenó de madeira com jaqueta puffer rosa vibrante junto com o Grinch atrás dele.',
    src: '/images/christmas/natal-homem-treno-grinch-rosa.jpg',
    swapPrompt:
      'Replace ONLY the laughing man sitting in front on the wooden snow sled in Image 1 with the EXACT man from Image 2, keeping the joyful dynamic action pose wearing the bright pink puffer jacket, white top, charcoal snow pants and black winter gloves. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, big laugh and hairstyle. Keep the grumpy green Grinch wearing a matching pink puffer jacket behind him, flying snow spray, wooden toboggan sled and snowy pine trees of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-pb-gorro-vermelho',
    title: 'Retrato P&B Editorial · Gorro & Gola Vermelha',
    alt: 'Retrato editorial em preto e branco com destaque seletivo em vermelho no gorro de Papai Noel e suéter gola alta sob sobretudo cinza.',
    src: '/images/christmas/natal-homem-pb-gorro-vermelho.jpg',
    swapPrompt:
      'Replace ONLY the man in the dramatic selective-color black-and-white studio portrait in Image 1 with the EXACT man from Image 2, keeping the direct editorial portrait pose wearing the vibrant red knitted turtleneck sweater, grey wool overcoat and classic red-and-white plush Santa hat. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, natural skin microdetail and realistic eyes rendered in crisp monochrome while keeping ONLY the Santa hat and turtleneck in vivid red, with the clean grey studio backdrop of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-sueter-luzinhas-chao',
    title: 'Suéter de Natal & Luzinhas · Sentado no Tapete',
    alt: 'Homem sentado de pernas cruzadas no tapete usando touca vermelha, suéter tricotado creme com Papais Noéis e segurando fio de luzinhas acesas.',
    src: '/images/christmas/natal-homem-sueter-luzinhas-chao.jpg',
    swapPrompt:
      'Replace ONLY the man sitting cross-legged on the rug holding glowing fairy lights in Image 1 with the EXACT man from Image 2, keeping the cozy relaxed pose resting his cheek on his hand while wearing the red pom-pom knit beanie, cream holiday knit sweater with Santa Claus pattern, cream cable-knit pants and red socks. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail and realistic eyes. Keep the glowing warm fairy lights in his hand, lit Christmas tree bokeh behind him and warm intimate holiday lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-noel-rena-estudios',
    title: 'Papai Noel Rebelde · Rena & Óculos Amarelo',
    alt: 'Homem vestido de Papai Noel com óculos aviador amarelo, relógio dourado e pose editorial ao lado de uma rena de verdade com confetes dourados.',
    src: '/images/christmas/natal-homem-noel-rena-estudios.jpg',
    swapPrompt:
      'Replace ONLY the stylish man dressed as Santa Claus beside the real reindeer in Image 1 with the EXACT man from Image 2, keeping the confident editorial pose wearing the plush crimson velvet Santa suit, black belt, Santa hat, yellow-tinted aviator sunglasses and gold watch while holding the reindeer reins. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail and expression. Keep the realistic reindeer on the left, deep burgundy studio backdrop, floating gold confetti and dramatic fashion lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-globo-neve-maos',
    title: 'Globo de Neve Iluminado · Suéter Natalino',
    alt: 'Homem de touca preta e suéter natalino creme segurando um globo de neve de vidro com mini árvore iluminada em frente à árvore de Natal.',
    src: '/images/christmas/natal-homem-globo-neve-maos.jpg',
    swapPrompt:
      'Replace ONLY the man holding the glowing snow globe in Image 1 with the EXACT man from Image 2, keeping the warm close-up portrait pose wearing the black ribbed beanie and cream knitted Santa-pattern Christmas sweater. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and gentle smile. Keep the detailed glass snow globe with miniature lit Christmas tree and red base, warm bokeh lights and cozy living room background of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-caixa-verde-grinch',
    title: 'Cabine Verde com o Grinch · Casaco de Pelúcia',
    alt: 'Homem sorridente usando gorro e casaco peludo verde-limão dentro de uma cabine toda forrada de pelúcia verde com o Grinch atrás dele.',
    src: '/images/christmas/natal-homem-caixa-verde-grinch.jpg',
    swapPrompt:
      'Replace ONLY the smiling man in the foreground wearing the lime-green faux-fur coat and trapper hat in Image 1 with the EXACT man from Image 2, keeping the playful pose with green knit gloves clasped in front and dark cargo pants. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and warm smile. Keep the Grinch standing behind him, the entire lime-green furry studio box room with confetti sprinkles and playful studio lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-rasgando-papel-presente',
    title: 'Surpresa no Papel de Presente · Estrelas',
    alt: 'Rosto sorridente de homem com gorro de Papai Noel saindo de dentro de um papel de presente vermelho com estrelas brancas e douradas rasgado.',
    src: '/images/christmas/natal-homem-rasgando-papel-presente.jpg',
    swapPrompt:
      'Replace ONLY the smiling man peeking through the torn red wrapping paper in Image 1 with the EXACT man from Image 2, keeping the fun close-up pose wearing the classic plush red-and-white Santa hat. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and bright smile. Keep the glossy red Christmas wrapping paper covered in white and gold stars with realistic white torn edges and bright studio lighting of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-pijama-renas-caneca',
    title: 'Pijama de Renas & Caneca · Lareira Acesa',
    alt: 'Homem sentado em poltrona de veludo vermelho vestindo pijama natalino de renas segurando caneca fumegante em frente à lareira acesa.',
    src: '/images/christmas/natal-homem-pijama-renas-caneca.jpg',
    swapPrompt:
      'Replace ONLY the man sitting on the tufted red velvet chair holding the steaming holiday mug in Image 1 with the EXACT man from Image 2, keeping the cozy contemplative pose wearing the matching red-and-white reindeer print Christmas pajamas. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the ceramic holiday mug with rising steam, tufted burgundy armchair, crackling stone fireplace in the background and warm firelight glow of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-mosaico-16-poses',
    title: 'Mosaico Natalino · 16 Expressões Divertidas',
    alt: 'Grade 4x4 estilo cabine de fotos com 16 retratos natalinos variados do mesmo homem usando gorro, chifres de rena, biscoito, caneca e neve.',
    src: '/images/christmas/natal-homem-mosaico-16-poses.jpg',
    swapPrompt:
      'Replace the man in ALL 16 tiles of the 4x4 Christmas photo-booth collage in Image 1 with the EXACT man from Image 2, strictly preserving his recognizable facial identity, facial structure, age, skin tone, natural skin microdetail and hairstyle consistently across every single frame. Keep every playful expression, pose and festive prop in each of the 16 grid cells (Santa hat wave, hot cocoa mug, sunglasses, mini tree, reindeer antlers, fairy lights, gingerbread man, blowing snow with gold bowtie) and crisp white grid borders of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-preso-globo-neve',
    title: 'Dentro do Globo de Neve · Limpando o Vidro',
    alt: 'Cena criativa de homem de suéter natalino vermelho agachado dentro de um globo de neve limpando o vidro embaçado com um pano.',
    src: '/images/christmas/natal-homem-preso-globo-neve.jpg',
    swapPrompt:
      'Replace ONLY the man crouching inside the glass snow globe wiping the condensation with a cloth in Image 1 with the EXACT man from Image 2, keeping the playful surreal pose wearing the red Nordic snowflake Christmas sweater and beige trousers with one hand pressed against the glass. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and hairstyle. Keep the realistic glass snow globe with misted glass, mini pine trees, fake snow, glossy red-and-gold base, wooden table and glowing Christmas tree behind of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-homem-cavalinho-papai-noel',
    title: 'Cavalinho no Papai Noel · Rua Nevando',
    alt: 'Homem sorridente de touca e moletom preto andando de cavalinho nas costas do Papai Noel em uma rua europeia nevando com luzes de Natal.',
    src: '/images/christmas/natal-homem-cavalinho-papai-noel.jpg',
    swapPrompt:
      'Replace ONLY the laughing man riding piggyback on Santa Claus’s back in Image 1 with the EXACT man from Image 2, keeping the joyful candid pose wearing the black knit beanie, black hoodie, black jeans and black sneakers with arms wrapped around Santa’s shoulders. Strictly preserve the uploaded man’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes and big open-mouth laugh. Keep the joyful Santa Claus carrying him, falling snowflakes, festive European cobblestone street with garlands and warm streetlamps of Image 1.',
    subjectType: 'homem',
    categories: ['Homem', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-casal-dupla-vermelho',
    title: 'Retrato Natalino em Dupla',
    alt: 'Retrato natalino de estúdio em dupla usando gorros de Papai Noel e suéteres vermelhos de renas combinando em fundo vermelho.',
    src: '/images/christmas/natal-casal-dupla-vermelho.png',
    swapPrompt:
      'Replace the couple/people in Image 1 with the EXACT people from Image 2, strictly preserving each person’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, realistic eyes, hair and warm holiday expressions. Keep the matching red reindeer Christmas knit sweaters, plush red-and-white Santa hats, warm studio portrait lighting and rich crimson backdrop of Image 1.',
    subjectType: 'familia',
    categories: ['Família', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-familia-mae-filho-champagne',
    title: 'Mãe & Filho · Editorial Champagne',
    alt: 'Mãe de vestido champagne abraçada carinhosamente com o filho no sofá creme ao lado da árvore de Natal iluminada.',
    src: '/images/christmas/natal-familia-mae-filho-champagne.jpg',
    swapPrompt:
      'Replace the mother and child in Image 1 with the EXACT people from Image 2, strictly preserving each person’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, eyes, hair and warm affectionate smiles. Keep the elegant champagne satin dress, cream linen child outfit, cozy cream sofa, deep green wall, lit Christmas tree with bronze ribbons and warm editorial holiday lighting of Image 1.',
    subjectType: 'familia',
    categories: ['Família', 'Natal', 'Editorial'],
    isBuiltIn: true,
  },
  {
    id: 'natal-familia-mae-filha-vermelho',
    title: 'Mãe & Filha · Vestido Vermelho',
    alt: 'Mãe e filha de vestido vermelho trocando carinho no sofá em frente à árvore de Natal iluminada.',
    src: '/images/christmas/natal-familia-mae-filha-vermelho.jpg',
    swapPrompt:
      'Replace the mother and daughter in Image 1 with the EXACT people from Image 2, strictly preserving each person’s recognizable facial identity, facial structure, age, skin tone, natural skin microdetail, eyes, hair and tender smiling expressions looking at each other. Keep the matching rich crimson holiday dresses, cozy cream sofa, glowing Christmas trees with gold ornaments and warm festive lighting of Image 1.',
    subjectType: 'familia',
    categories: ['Família', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-familia-branco-estudio',
    title: 'Família Completa · Look Branco Estúdio',
    alt: 'Pai, mãe e filhos em harmonia usando roupas brancas natalinas com gorro e laço vermelho em frente ao bokeh da árvore.',
    src: '/images/christmas/natal-familia-branco-estudio.jpg',
    swapPrompt:
      'Replace the family members in Image 1 with the EXACT people from Image 2, strictly preserving every family member’s recognizable facial identity, age, skin tone, natural skin microdetail, eyes, hair and joyful holiday smiles. Keep the coordinated crisp white holiday outfits (white turtleneck, white off-shoulder dress, tulle dress with red bow, Santa hat), warm glowing Christmas tree bokeh backdrop and clean studio portrait lighting of Image 1.',
    subjectType: 'familia',
    categories: ['Família', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-familia-sueter-renas-bege',
    title: 'Família · Suéteres de Renas Combinando',
    alt: 'Pai, mãe e filho usando suéteres tricotados bege natalinos de renas combinando em frente à árvore dourada.',
    src: '/images/christmas/natal-familia-sueter-renas-bege.jpg',
    swapPrompt:
      'Replace the family in Image 1 with the EXACT family members from Image 2, strictly preserving each person’s recognizable facial identity, age, skin tone, natural skin microdetail, eyes, hair and warm holiday smiles. Keep the matching cream Nordic reindeer knit sweaters, beige trousers, densely lit golden-and-champagne Christmas tree right behind them and cozy bright holiday studio lighting of Image 1.',
    subjectType: 'familia',
    categories: ['Família', 'Natal', 'Aconchego'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-tapete-bola-vermelha',
    title: 'Menino no Tapete · Bola Vermelha',
    alt: 'Bebê menino de gorro de Papai Noel e conjuntinho bege de bruços no tapete branco ao lado da bola vermelha gigante e árvore iluminada.',
    src: '/images/christmas/natal-bebe-tapete-bola-vermelha.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby lying on the white rug in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and adorable expression. GENDER-ADAPTIVE STYLING: keep the plush red-and-white Santa hat and cozy cream festive baby romper for a baby boy (or adapt subtly for a baby girl while keeping the cozy holiday feel). Keep the glossy giant red ornament, armchair with "Merry Little Christmas" pillow, glowing Christmas tree and snowy window of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-lanterna-papai-noel',
    title: 'Menino com Lanterna Iluminada',
    alt: 'Bebê menino de gorro de Papai Noel e suéter tricô bege sentado segurando lanterna natalina iluminada.',
    src: '/images/christmas/natal-bebe-lanterna-papai-noel.jpg',
    swapPrompt:
      'Replace ONLY the seated baby holding the glowing Christmas lantern in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, sparkling eyes, hair and curious expression. GENDER-ADAPTIVE STYLING: keep the cozy beige ribbed knit sweater, tan pants and red-and-white Santa hat for a baby boy (or adapt gently for a baby girl). Keep the antique brass snow-globe lantern glowing with a tiny Santa inside, hanging pine branches with glowing mini houses and warm studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-sueter-merry-christmas',
    title: 'Menino no Trenó · Suéter Vermelho',
    alt: 'Bebê menino com gorro de Papai Noel e suéter vermelho Merry Christmas sentado no trenó de veludo em frente à árvore.',
    src: '/images/christmas/natal-bebe-sueter-merry-christmas.jpg',
    swapPrompt:
      'Replace ONLY the baby seated in the crimson velvet sleigh in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and charming expression. GENDER-ADAPTIVE STYLING: keep the red knit "MERRY CHRISTMAS" baby sweater and plush red-and-white Santa hat (works naturally for both baby boy and baby girl). Keep the dark wooden sleigh lined with glossy crimson satin, glowing Christmas tree bokeh and rich studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-lhama-balanco-arvore',
    title: 'Menino na Lhama de Balanço · Árvore Branca',
    alt: 'Bebê sorrindo com conjuntinho tricô creme abraçado a uma lhama de pelúcia de balanço em frente à árvore de Natal nevada.',
    src: '/images/christmas/natal-bebe-lhama-balanco-arvore.jpg',
    swapPrompt:
      'Replace ONLY the happy smiling toddler/baby riding the plush cream rocking llama in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and joyful smile. GENDER-ADAPTIVE STYLING: keep the cozy cream ribbed knit baby sweater, matching knit pants and white sneakers (works naturally for both baby boy and baby girl). Keep the adorable fluffy cream rocking llama on wooden rockers, white faux-fur rug, snow-flocked Christmas tree with white baubles and warm holiday bokeh of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-fantasia-ursinho-pelucias',
    title: 'Ursinho de Pelúcia · Mar de Ursinhos',
    alt: 'Bebê sorrindo fantasiado de ursinho marrom segurando um ursinho de pelúcia cercado por dezenas de ursinhos em frente à lareira e árvore.',
    src: '/images/christmas/natal-bebe-fantasia-ursinho-pelucias.jpg',
    swapPrompt:
      'Replace ONLY the beaming baby dressed in the plush brown teddy-bear hooded costume in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, bright eyes, hair and joyful laugh while holding the small brown teddy bear. The cozy brown bear-ear onesie works naturally for either a baby boy or baby girl. Keep the sea of soft plush teddy bears around the baby, glowing Christmas tree, warm illuminated fireplace and magical studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Criativo', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-negro-meu-primeiro-natal',
    title: 'Meu Primeiro Natal · Menino no Tapete',
    alt: 'Bebê menino negro sorrindo de bruços com macacão vermelho masculino de gola branca ao lado da placa Meu Primeiro Natal.',
    src: '/images/christmas/natal-bebe-negro-meu-primeiro-natal.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby lying on the fluffy cream rug in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, hair and joyful smile. GENDER-ADAPTIVE STYLING: keep the festive red knitted baby romper with crisp white collar for a baby boy, or adapt gently into a red holiday dress/romper with delicate bow for a baby girl. Keep the rustic chalkboard sign "Meu primeiro Natal", mini wrapped gifts and lit Christmas tree bokeh of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-negra-circulo-luzinhas',
    title: 'Círculo de Luzinhas · Menina no Tapete',
    alt: 'Bebê menina negra sorrindo no tapete fofo cercada por círculo de luzinhas douradas e bolas vermelhas usando romper e lacinho vermelho.',
    src: '/images/christmas/natal-bebe-negra-circulo-luzinhas.jpg',
    swapPrompt:
      'Replace ONLY the laughing baby in the center of the golden fairy-light circle in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, hair and bright smile. GENDER-ADAPTIVE STYLING: keep the festive red knit romper and delicate red bow headband for a baby girl, or remove the hair bow completely and dress in a cozy red knit baby boy romper/onesie for a baby boy. Keep the glowing fairy-light circle, glossy red baubles and fluffy cream rug of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-negro-casaco-neve',
    title: 'Casaco Vermelho & Gorro · Neve',
    alt: 'Bebê menino negro sorrindo com casaco vermelho de botões dourados e gorro de Papai Noel tricotado pegando flocos de neve.',
    src: '/images/christmas/natal-bebe-negro-casaco-neve.jpg',
    swapPrompt:
      'Replace ONLY the laughing baby in Image 1 with the EXACT baby from Image 2, keeping the adorable pose reaching out to catch gentle snowflakes while strictly preserving the baby’s real facial identity, age, skin tone, hair and radiant smile. GENDER-ADAPTIVE STYLING: keep the classic festive red winter coat with gold buttons and knitted red Santa beanie (adapt headwear gently if baby girl or keep cozy Santa hat for both). Keep the warm brick wall, glowing window, frosted Christmas tree and falling snow of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-negra-caixa-presente',
    title: 'Surpresa na Caixa · Menina no Natal',
    alt: 'Bebê menina negra sorrindo saindo de uma caixa de presente vermelha com laço dourado em cenário doce com quebra-nozes e gingerbread.',
    src: '/images/christmas/natal-bebe-negra-caixa-presente.jpg',
    swapPrompt:
      'Replace ONLY the beaming baby peeking out of the round red Christmas gift box in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and joyful smile. GENDER-ADAPTIVE STYLING: keep the festive red outfit with lace collar and sparkling red bow for a baby girl, or remove the bow/lace and dress in a festive red-and-cream baby boy knit romper/collar for a baby boy. Keep the round red gift box with giant gold-trimmed bow, Nutcracker, gingerbread house backdrop and warm studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-negro-meia',
    title: 'Soneca na Meia de Natal · Newborn',
    alt: 'Bebê recém-nascido negro dormindo serenamente dentro da meia vermelha de Papai Noel sobre tapete branco fofo.',
    src: '/images/christmas/natal-bebe-negro-meia.jpg',
    swapPrompt:
      'Replace ONLY the sleeping newborn baby inside the plush red-and-white Christmas stocking in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, hair and peaceful sleeping expression. Works naturally for either a baby boy or baby girl. Keep the red velvet stocking with fluffy white trim, snowy white faux-fur rug and soft dreamy studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menino', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-negra-poltrona-veludo',
    title: 'Poltroninha de Veludo · Menina',
    alt: 'Bebê menina negra sorrindo apoiada na mini poltrona de veludo vermelho com lanterna iluminada, presentes e quebra-nozes.',
    src: '/images/christmas/natal-bebe-negra-poltrona-veludo.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby leaning over the armrest of the miniature red velvet armchair in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, hair and happy laugh. GENDER-ADAPTIVE STYLING: keep the festive red lace-collared outfit and sparkling red bow for a baby girl, or remove the bow/lace and dress in a festive red-and-white baby boy romper/shirt for a baby boy. Keep the tufted miniature red velvet armchair, glowing white lantern, wrapped plaid gifts and Nutcracker backdrop of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-meia-papai-noel',
    title: 'Dormindo na Meia de Natal',
    alt: 'Bebê dormindo serenamente dentro de uma meia vermelha fofa de Papai Noel sobre tapete branco macio.',
    src: '/images/christmas/natal-bebe-meia-papai-noel.jpg',
    swapPrompt:
      'Replace ONLY the sleeping baby inside the plush red-and-white Christmas stocking in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, hair and delicate proportions. Adapt any subtle styling naturally to match the baby’s gender (girl or boy) from Image 2. Keep the cozy red velvet stocking with fluffy white trim, snowy-white faux-fur rug and soft dreamy studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-circulo-luzinhas',
    title: 'Círculo de Luzinhas & Bolas',
    alt: 'Bebê sorrindo deitado no tapete fofo cercado por um círculo de luzinhas douradas e bolas de Natal vermelhas.',
    src: '/images/christmas/natal-bebe-circulo-luzinhas.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby lying in the center of the glowing fairy-light circle in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and joyful smile. GENDER-ADAPTIVE STYLING: adapt the red Christmas outfit and headband/accessory naturally to the baby’s gender (if baby boy: remove the hair bow completely and dress in a cozy red knit baby romper/onesie or tiny Santa beanie; if baby girl: keep the festive red knit romper and delicate red bow). Keep the circular warm fairy lights, glossy red baubles, fluffy cream rug and overhead studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-ursinho-arvore',
    title: 'Estúdio com Ursinho & Árvore',
    alt: 'Bebê sorrindo apoiado na cadeirinha de madeira ao lado de um ursinho gigante e árvore de Natal vermelha.',
    src: '/images/christmas/natal-bebe-ursinho-arvore.jpg',
    swapPrompt:
      'Replace ONLY the happy baby standing beside the little wooden chair in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and bright smile. GENDER-ADAPTIVE STYLING: adapt the festive red-and-white outfit and shoes naturally to match the baby’s gender (if baby boy: replace the red dress and hair bow with a classic red-and-white festive suspender romper/shirt and tiny red baby moccasins; if baby girl: keep the charming red-and-white holiday dress and delicate bow). Keep the giant cream teddy bear, wooden mini chair, red decorated Christmas tree, festive pillows and bright cozy studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-casaco-neve-janela',
    title: 'Casaco Vermelho na Neve',
    alt: 'Bebê sorrindo de casaco vermelho com botões dourados e boina pegando flocos de neve em frente à janela iluminada.',
    src: '/images/christmas/natal-bebe-casaco-neve-janela.jpg',
    swapPrompt:
      'Replace ONLY the laughing baby in Image 1 with the EXACT baby from Image 2, keeping the adorable pose reaching out with both hands to catch gentle snowflakes while strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and joyful expression. GENDER-ADAPTIVE STYLING: keep the festive red double-breasted winter coat with gold buttons and adapt the headwear naturally to the baby’s gender (beret or cute knitted red Santa beanie/cap for a boy, beret for a girl). Keep the warm brick wall, softly glowing winter window, frosted Christmas tree and magical falling snow of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-berco-madeira-arvore',
    title: 'Bercinho de Madeira & Árvore',
    alt: 'Bebê sentado no bercinho de madeira olhando encantado para a árvore de Natal vermelha iluminada.',
    src: '/images/christmas/natal-bebe-berco-madeira-arvore.jpg',
    swapPrompt:
      'Replace ONLY the baby sitting inside the charming wooden crib in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, curious eyes and hair. GENDER-ADAPTIVE STYLING: adapt the festive red-and-white outfit and accessory to match the baby’s gender (if baby boy: remove the hair bow and dress in a crisp white collared shirt with red velvet romper/overalls; if baby girl: keep the red-and-white festive dress and delicate red bow). Keep the vintage wooden mini crib, lush red-and-gold Christmas tree, dark green pillow and warm studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-meu-primeiro-natal-tapete',
    title: 'Meu Primeiro Natal · Tapete & Árvore',
    alt: 'Bebê de bruços sorrindo no tapete branco ao lado da plaquinha Meu Primeiro Natal com árvore iluminada ao fundo.',
    src: '/images/christmas/natal-bebe-meu-primeiro-natal-tapete.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby doing tummy-time on the fluffy cream rug in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and radiant smile. GENDER-ADAPTIVE STYLING: adapt the festive red outfit and accessory to match the baby’s gender (if baby boy: remove the headband/bow completely and dress in a cute red knit romper or festive overalls; if baby girl: keep the red ruffled outfit and small red bow). Keep the rustic wooden chalkboard sign reading "Meu primeiro Natal", mini wrapped gifts and dreamy lit Christmas tree bokeh of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-meu-primeiro-natal-ursinho',
    title: 'Meu Primeiro Natal · Abraço no Ursinho',
    alt: 'Bebê sorrindo abraçado no ursinho marrom sobre tapete fofo com a plaquinha Meu Primeiro Natal e presentes.',
    src: '/images/christmas/natal-bebe-meu-primeiro-natal-ursinho.jpg',
    swapPrompt:
      'Replace ONLY the joyful baby cuddling the brown plush teddy bear on the fluffy cream blanket in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and happy laugh. GENDER-ADAPTIVE STYLING: adapt the festive red outfit to match the baby’s gender (if baby boy: remove the headband and dress in a cozy red knit baby sweater/romper; if baby girl: keep the festive red holiday outfit and subtle headband). Keep the adorable brown teddy bear, chalkboard sign reading "Meu primeiro Natal", red and gold gift boxes and warm studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-meu-primeiro-natal-aereo',
    title: 'Meu Primeiro Natal · Retrato Aéreo',
    alt: 'Retrato visto de cima de bebê no tapete branco com plaquinha Meu Primeiro Natal, ursinho, ramos de pinheiro e mini presentes.',
    src: '/images/christmas/natal-bebe-meu-primeiro-natal-aereo.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby lying on the fluffy white rug in this top-down flat-lay portrait (Image 1) with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and joyful smile. GENDER-ADAPTIVE STYLING: adapt the red velvet holiday outfit naturally to match the baby’s gender (if baby boy: remove the headband/bow and dress in a tailored red velvet baby romper/overalls with white collar; if baby girl: keep the red velvet dress and matching bow). Keep the chalkboard sign "Meu primeiro Natal", brown teddy bear, pine branches, pinecones, mini wrapped gifts and crisp overhead lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-cavalinho-madeira',
    title: 'Cavalinho de Balanço & Gorro',
    alt: 'Bebê de perfil com gorro vermelho de tricô brincando no cavalinho de balanço de madeira em frente à lareira com meias e ursinho.',
    src: '/images/christmas/natal-bebe-cavalinho-madeira.jpg',
    swapPrompt:
      'Replace ONLY the baby riding the vintage white wooden rocking horse in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, hair and adorable side-profile expression. GENDER-ADAPTIVE STYLING: keep the cozy knitted red Santa hat with white pom-pom and adapt the cream-and-burgundy knit outfit naturally to match the baby’s gender (cozy cream cable-knit romper/shorts for a boy, cream lace-knit romper for a girl). Keep the wooden rocking horse, plush teddy bear, fireplace with knit stockings, firewood stack and warm neutral studio ambiance of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-caixa-presente-laco',
    title: 'Surpresa na Caixa de Presente',
    alt: 'Bebê sorrindo saindo de dentro de uma caixa redonda vermelha com laço dourado em cenário doce com quebra-nozes e biscoito gingerbread.',
    src: '/images/christmas/natal-bebe-caixa-presente-laco.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby peeking out of the round red Christmas gift box in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, bright eyes, hair and happy smile. GENDER-ADAPTIVE STYLING: adapt the outfit and headwear naturally to match the baby’s gender (if baby boy: replace the glittery red bow headband with a cute red velvet Santa cap or bare hair and dress in a festive red-and-cream baby sweater/collar; if baby girl: keep the sparkling red bow and white-collared festive outfit). Keep the round red gift box with giant gold-trimmed red bow, Nutcracker soldier, gingerbread house backdrop, candy canes and magical warm studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-poltrona-veludo-vermelho',
    title: 'Poltroninha de Veludo Vermelho',
    alt: 'Bebê apoiado sorrindo na mini poltrona de veludo vermelho com lanterna iluminada, presentes e cenário encantado de Natal.',
    src: '/images/christmas/natal-bebe-poltrona-veludo-vermelho.jpg',
    swapPrompt:
      'Replace ONLY the happy baby leaning over the armrest of the miniature red velvet armchair in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, eyes, hair and joyful smile. GENDER-ADAPTIVE STYLING: adapt the festive red outfit and headwear naturally to match the baby’s gender (if baby boy: remove the hair bow completely and dress in a classic festive red-and-white baby romper/shirt; if baby girl: keep the festive red lace-collared outfit and sparkling bow). Keep the tufted miniature red velvet armchair, glowing white lantern, wrapped plaid gifts, Nutcracker and whimsical holiday studio backdrop of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-mini-papai-noel-sofa',
    title: 'Mini Papai Noel · Soneca & Biscoitos',
    alt: 'Bebê dormindo vestido de Papai Noel no sofá bege ao lado de bandeja com leite e cookies e árvore de Natal iluminada ao fundo.',
    src: '/images/christmas/natal-bebe-mini-papai-noel-sofa.jpg',
    swapPrompt:
      'Replace ONLY the sleeping baby dressed as Santa Claus on the beige sofa in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, hair and peaceful sleeping proportions. Adapt the cozy red velvet Santa suit with white trim, black belt with gold buckle and Santa hat naturally to match the baby’s gender (girl or boy) from Image 2. Keep the wooden tray with two glasses of milk and chocolate chip cookies, beige linen sofa cushions and softly blurred glowing Christmas tree behind them from Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-xadrez-arvore-flatlay',
    title: 'Retrato Xadrez · Árvore no Tapete',
    alt: 'Retrato aéreo de bebê sorrindo no tapete branco com look xadrez natalino segurando bonequinho ao lado de árvore de festão e bolas vermelhas.',
    src: '/images/christmas/natal-bebe-xadrez-arvore-flatlay.jpg',
    swapPrompt:
      'Replace ONLY the smiling baby lying on the fluffy white blanket in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, sparkling eyes, hair and joyful smile. GENDER-ADAPTIVE STYLING: keep the classic red-and-white Christmas plaid fabric pattern and adapt the outfit and headwear to match the baby’s gender (if baby boy: remove the plaid bow headband completely and dress in a charming matching red-and-white plaid baby romper/overalls with red knit booties; if baby girl: keep the plaid ruffled dress, matching plaid bow and red knit booties). Keep the cute plush Christmas elf doll, flat-lay evergreen garland tree topped with a red star and red baubles, fluffy white snow clouds and crisp bright overhead lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-ursinho-branco-neve',
    title: 'Ursinho Polar · Poltrona na Neve',
    alt: 'Bebê dormindo com macacão fofo de ursinho branco sentado na mini poltrona listrada cercado por pinheiros nevados e boneco de neve.',
    src: '/images/christmas/natal-bebe-ursinho-branco-neve.jpg',
    swapPrompt:
      'Replace ONLY the sleeping baby wearing the fluffy white bear-ear fleece onesie in the miniature striped armchair in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, delicate features and peaceful sleeping expression. The cozy white polar-bear hooded onesie works naturally for either a baby girl or baby boy. Keep the miniature navy-and-white striped wingback armchair, soft snowy floor, frosted pine trees, cheerful snowman with plaid scarf and gentle falling snowflakes of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
  {
    id: 'natal-bebe-mini-arvore-gorro-luzes',
    title: 'Sorriso & Mini Árvore Iluminada',
    alt: 'Bebê sorrindo sentado no tapete branco com gorro de Papai Noel e roupinha vermelha ao lado da mini árvore com presentes e cortina de luzinhas.',
    src: '/images/christmas/natal-bebe-mini-arvore-gorro-luzes.jpg',
    swapPrompt:
      'Replace ONLY the happy smiling baby sitting on the fluffy white rug in Image 1 with the EXACT baby from Image 2, strictly preserving the baby’s real facial identity, age, skin tone, bright eyes, hair and joyful smile. GENDER-ADAPTIVE STYLING: keep the cute red-and-white plush Santa hat and adapt the red velvet Christmas outfit naturally to match the baby’s gender (if baby boy: dress in a cozy red velvet baby romper/overalls with white trim and white collar; if baby girl: keep the red velvet holiday dress with white collar and fluffy white trim). Keep the glowing miniature Christmas tree, red and green wrapped gifts, soft white curtain with warm fairy lights and bright dreamy studio lighting of Image 1.',
    subjectType: 'bebe',
    categories: ['Bebê', 'Menina ou Menino', 'Natal'],
    isBuiltIn: true,
  },
];

export const BUILTIN_NATAL_CREATIVE_PRODUCT_SCENES: StudioAlbumScene[] = [
  {
    id: 'natal-produto-balm-cachecol',
    title: 'Produto na Neve · Cachecol Tricô',
    alt: 'Produto na neve com cachecol de tricô creme e pompons ao sol de inverno.',
    src: '/images/christmas/natal-produto-balm-cachecol.jpg',
    swapPrompt:
      'Replace ONLY the coral-pink tube labeled "SUA MARCA AQUI" in Image 1 with the EXACT product from Image 2 standing upright in the sunlit fluffy snow, wrapped snugly with the cream knitted wool scarf and pompoms without covering the main brand label. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact shape, cap, colors, label typography and logo. Keep the snowy alpine pines, crisp winter sunlight and shallow depth of field of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Beleza'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-batom-fita',
    title: 'Luxo Flutuante · Fita de Cetim',
    alt: 'Produto flutuando acima de pedestal de mármore e ouro envolvido por fita de cetim vermelha, pinha e bolas de Natal.',
    src: '/images/christmas/natal-produto-batom-fita.jpg',
    swapPrompt:
      'Replace ONLY the floating lipstick and cap labeled "SUA MARCA AQUI" in Image 1 with the EXACT product from Image 2 floating heroically above the marble-and-gold pedestal, gracefully encircled by the swirling crimson satin ribbon. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s real silhouette, materials, reflections, label typography and logo. Keep the emerald backdrop, golden star, pinecone, baubles and warm luxury studio lighting of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-esmalte-natal',
    title: 'Pedestal Dourado · Trilha de Luz',
    alt: 'Produto flutuando sobre pedestal de mármore e ouro cercado por trilha de luz dourada e enfeites de Natal.',
    src: '/images/christmas/natal-produto-esmalte-natal.jpg',
    swapPrompt:
      'Replace ONLY the floating burgundy bottle labeled "SUA MARCA AQUI" in Image 1 with the EXACT product from Image 2 floating cleanly above the marble-and-gold pedestal surrounded by the delicate glowing golden light trail, mini gift box, gold star, pinecone and baubles. Remove all "SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact shape, cap, colors, label typography and logo. Keep the warm studio lighting and festive background of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-arvore-latas',
    title: 'Geladeira Nevando · Árvore de Produtos',
    alt: 'Pirâmide de produtos formando uma árvore de Natal com estrela dourada dentro de geladeira vintage com gelo.',
    src: '/images/christmas/natal-produto-arvore-latas.jpg',
    swapPrompt:
      'Replace the stacked green cans forming the Christmas tree inside the frosted refrigerator in Image 1 with the EXACT product from Image 2 arranged neatly in the same Christmas-tree pyramid topped with the golden star. Preserve 100% of the uploaded product’s real colors, branding and material reflections with realistic cold condensation. Keep the frosted vintage fridge interior, icy shelves and warm overhead fridge lamp of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Bebidas'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-joalheria-veludo',
    title: 'Veludo Terracota · Editorial Luxo',
    alt: 'Peças de luxo sobre veludo vermelho-terracota com iluminação direcional sofisticada.',
    src: '/images/christmas/natal-produto-joalheria-veludo.jpg',
    swapPrompt:
      'Replace the featured gold jewelry pieces on the deep crimson-terracotta velvet fabric in Image 1 with the EXACT product from Image 2 arranged cleanly with balanced editorial spacing. Preserve 100% of the uploaded piece’s exact shape, colors, logo, materials and proportions. Keep the soft velvet folds, warm directional studio light and luxury shadows of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-carro-madeira',
    title: 'Pedestal Mármore · Presentes & Pinhas',
    alt: 'Produto flutuando acima de pedestal de mármore com aro dourado cercado por presentes, pinhas e bola dourada.',
    src: '/images/christmas/natal-produto-carro-madeira.jpg',
    swapPrompt:
      'Replace ONLY the floating green wooden toy car above the marble-and-gold pedestal in Image 1 with the EXACT product from Image 2 floating cleanly in the same center hero position. Preserve 100% of the uploaded product’s exact shape, colors, label typography, logo and realistic reflections. Keep the marble pedestal, floating wrapped gifts, pinecones, golden star, bauble, pine sprigs and dark emerald studio lighting of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-gingerbread-neve',
    title: 'Produto na Neve · Mini Biscoitos Gingerbread',
    alt: 'Produto em destaque na neve fofa cercado por mini bonecos de biscoito gingerbread com gorros de Natal em fundo vermelho.',
    src: '/images/christmas/natal-produto-gingerbread-neve.jpg',
    swapPrompt:
      'Replace ONLY the rose-gold high-heel sandal standing in the snow in Image 1 with the EXACT product from Image 2 positioned prominently in the same center hero spot resting in the fluffy white snow. Preserve 100% of the uploaded product’s exact shape, colors, label typography, logo, materials and natural shadows in the snow. Keep the adorable miniature gingerbread cookie figures wearing Santa hats brushing and shoveling snow around the product, wrapped red gift box, rich crimson backdrop and festive studio lighting of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-mao-grinch-pendurado',
    title: 'Mão do Grinch · Enfeite "It’s Time!"',
    alt: 'Mão peluda verde do Grinch segurando o produto como um enfeite de Natal pendurado com texto festivo It’s tiiimeeeee.',
    src: '/images/christmas/natal-produto-mao-grinch-pendurado.jpg',
    swapPrompt:
      'Replace ONLY the berry cheesecake hanging from the golden ornament cap in Image 1 with the EXACT product from Image 2 suspended cleanly as the hero holiday ornament held by the furry green Grinch hand with red Santa sleeve cuff. Preserve 100% of the uploaded product’s exact silhouette, packaging, colors, label typography and logo without distorting its proportions. Keep the mischievous green furry hand, golden ornament hook, playful warm cream studio background and festive red "It’s tiiimeeeee" typography of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-almofada-veludo-noel',
    title: 'Mão do Papai Noel · Almofada de Veludo',
    alt: 'Mão com luva vermelha do Papai Noel posicionando o produto sobre almofada de veludo vermelho com neve, mini árvores e presentes.',
    src: '/images/christmas/natal-produto-almofada-veludo-noel.jpg',
    swapPrompt:
      'Replace ONLY the copper insulated tumbler standing on the red velvet pillow in Image 1 with the EXACT product from Image 2 placed heroically upright on the plush crimson velvet cushion while Santa Claus’s red-gloved hand with fluffy white sleeve cuff gently holds or presents the top edge of the product. Preserve 100% of the uploaded product’s exact silhouette, colors, label typography, logo and studio reflections. Keep the snowy foreground, red velvet cushion, mini frosted Christmas trees, candy canes, wrapped gift and rich crimson backdrop of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-dentro-bola-vidro',
    title: 'Produto na Bola de Cristal · Laço Vermelho',
    alt: 'Produto exibido dentro de uma bola de vidro transparente com neve pendurada por laço vermelho em galho nevado.',
    src: '/images/christmas/natal-produto-dentro-bola-vidro.jpg',
    swapPrompt:
      'Replace ONLY the golden perfume bottle inside the transparent glass Christmas bauble in Image 1 with the EXACT product from Image 2 standing cleanly upright inside the snow-filled crystal glass ornament. Preserve 100% of the uploaded product’s exact shape, cap, colors, label typography, logo and subtle curved glass reflections. Keep the clear glass bauble resting in sparkling faux snow inside, crimson satin ribbon bow tied to the snow-dusted pine branch, warm golden bokeh lights and deep crimson holiday studio background of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-mao-ombro-velas',
    title: 'Editorial Luxo · Produto na Mão & Velas',
    alt: 'Mão elegante com pulseira dourada exibindo o produto em destaque ao lado de velas acesas e árvore de Natal champagne.',
    src: '/images/christmas/natal-produto-mao-ombro-velas.jpg',
    swapPrompt:
      'Replace ONLY the ornate perfume bottle held in the woman’s manicured hand in Image 1 with the EXACT product from Image 2 held naturally and heroically in the exact same hand position. Preserve 100% of the uploaded product’s exact silhouette, cap, colors, label typography, logo and soft warm highlights. Keep the elegant champagne lace sleeve, delicate gold bracelet, glowing ivory pillar candles, blurred champagne Christmas tree and bright quiet-luxury neutral wall of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-predio-paris-gigante',
    title: 'FOOH Paris · Prédio Produto Gigante',
    alt: 'Instalação gigante do produto transformado em prédio iluminado estilo Paris com neve caindo à noite e andares natalinos.',
    src: '/images/christmas/natal-produto-predio-paris-gigante.jpg',
    swapPrompt:
      'Replace ONLY the giant tube building labeled "COLOQUE A SUA MARCA AQUI" in Image 1 with a colossal architectural holiday flagship installation shaped like the EXACT product from Image 2, featuring glowing miniature Christmas interior windows carved inside the product’s lower facade while displaying 100% of the uploaded product’s real brand name, logo, colors and label typography cleanly on the upper facade. Remove all "COLOQUE A SUA MARCA AQUI" placeholder text completely. Keep the snowy Parisian twilight street, Haussmann buildings, falling snow and warm festive glow of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Viral'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-duendes-limpando',
    title: 'Duendes Polindo seu Produto · Mármore',
    alt: 'Dois duendes fofos de Natal polindo o produto sobre mesa de mármore com luzinhas douradas e árvore ao fundo.',
    src: '/images/christmas/natal-produto-duendes-limpando.jpg',
    swapPrompt:
      'Replace ONLY the white-and-blue jar labeled "COLOQUE A SUA MARCA AQUI" on the marble table in Image 1 with the EXACT product from Image 2 standing prominently in the exact same center spot while the two adorable miniature Christmas elves gently polish its sides with tiny white cloths. Remove all "COLOQUE A SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact shape, cap, colors, label typography and logo. Keep the two cute elves in red-and-green hats, dark marble table, pine sprigs, gold baubles and warm bokeh Christmas tree of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Divertido'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-mao-papai-noel-closeup',
    title: 'Papai Noel Segurando seu Produto',
    alt: 'Papai Noel sorrindo com luvas brancas segurando o produto em primeiro plano com árvore iluminada ao fundo.',
    src: '/images/christmas/natal-produto-mao-papai-noel-closeup.jpg',
    swapPrompt:
      'Replace ONLY the crimson dropper bottle labeled "COLOQUE A SUA MARCA AQUI" held in Santa Claus’s white-gloved hands in Image 1 with the EXACT product from Image 2 held proudly in sharp foreground focus by Santa Claus. Remove all "COLOQUE A SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact shape, cap, colors, label typography, logo and realistic reflections. Keep Santa Claus’s warm joyful smiling face, white beard, red velvet coat with gold embroidery, white gloves and warm glowing Christmas tree bokeh of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Viral'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-caixa-presente-seda',
    title: 'Caixa de Presente · Seda Vermelha & Laço',
    alt: 'Produto acomodado em caixa de presente branca forrada com papel de seda vermelho e laço de cetim ao lado de bolas douradas.',
    src: '/images/christmas/natal-produto-caixa-presente-seda.jpg',
    swapPrompt:
      'Replace ONLY the metallic blue bottle labeled "COLOQUE A SUA MARCA AQUI" resting inside the white gift box in Image 1 with the EXACT product from Image 2 nestled heroically upright in the crimson satin-textured paper inside the open gift box. Remove all "COLOQUE A SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact silhouette, cap, colors, label typography and logo. Keep the crisp white gift box, vibrant crimson satin ribbon bow, evergreen branches, gold ornaments and glowing Christmas tree bokeh of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-globo-neve-laco',
    title: 'Globo de Neve · Produto em Destaque',
    alt: 'Produto dentro de um globo de neve iluminado com pinheiros nevados, mini presentes e laço vermelho na base.',
    src: '/images/christmas/natal-produto-globo-neve-laco.jpg',
    swapPrompt:
      'Replace ONLY the dark red dropper bottle labeled "COLOQUE A SUA MARCA AQUI" inside the glass snow globe in Image 1 with the EXACT product from Image 2 standing cleanly upright in the exact center of the glowing snow globe. Remove all "COLOQUE A SUA MARCA AQUI" placeholder text completely and preserve 100% of the uploaded product’s exact shape, cap, colors, label typography, logo and subtle curved glass highlights. Keep the sparkling snow globe dome, miniature snow-dusted pine trees, tiny wrapped gifts, rich wooden base with crimson satin bow and warm festive bokeh of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Luxo'],
    isBuiltIn: true,
  },
  {
    id: 'natal-produto-caixa-feliz-natal-tag',
    title: 'Caixa Vermelha · Tag "Feliz Natal"',
    alt: 'Produto dentro de caixa de presente vermelha com laço dourado, papel de seda vermelho e tag artesanal Feliz Natal.',
    src: '/images/christmas/natal-produto-caixa-feliz-natal-tag.jpg',
    swapPrompt:
      'Replace ONLY the white-and-blue skincare jar labeled "COLOQUE A SUA MARCA AQUI" inside the red gift box in Image 1 with the EXACT product from Image 2 positioned prominently in the exact same center spot inside the open red holiday gift box. Remove all "COLOQUE A SUA MARCA AQUI" and "ZERO PORE PAD" placeholder text completely and preserve 100% of the uploaded product’s real silhouette, lid, colors, label typography and logo. Keep the rich red gift box, golden satin ribbon bow on the angled lid, red tissue paper, rustic kraft tag reading "Feliz Natal ♡" and warm Christmas bokeh of Image 1.',
    subjectType: 'produto',
    categories: ['Produtos', 'Criativos', 'Natal', 'Estúdio'],
    isBuiltIn: true,
  },
];

export const BUILTIN_NATAL_SCENES: StudioAlbumScene[] = [
  ...BUILTIN_NATAL_CREATIVE_PRODUCT_SCENES,
  ...BUILTIN_NATAL_PERSON_SCENES,
  ...GALLERY_ITEMS.map((item) => {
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
  }),
];

export const BUILTIN_STUDIO_ALBUMS: StudioAlbum[] = [
  {
    id: PET_ALBUM_ID,
    slug: 'pets',
    title: 'Álbum de Pets',
    subtitle: 'Substitua pelo seu gato ou cachorro em cenários exclusivos de estúdio',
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
    subtitle: 'Cenários exclusivos de Natal para Produtos, Mulher, Homem e Bebês com fotorrealismo extremo',
    theme: 'Natal',
    badge: 'Sazonal',
    subjectType: 'produto',
    coverSrc: '/images/christmas/natal-produto-globo-cristal-neve.jpg',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_NATAL_SCENES,
    updatedAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'album-natal-homem',
    slug: 'homem-no-natal',
    title: 'Homem no Natal',
    subtitle: 'Ensaio masculino editorial e divertido: Alpes, Papai Noel, Grinch, Globo de Neve e Lareira',
    theme: 'Natal · Homem',
    badge: '2K Novo',
    subjectType: 'homem',
    coverSrc: '/images/christmas/natal-homem-boneco-neve-alpes.jpg',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_NATAL_SCENES.filter((s) => s.subjectType === 'homem'),
    updatedAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'album-natal-mulher',
    slug: 'mulher-no-natal',
    title: 'Mulher no Natal',
    subtitle: 'Retratos femininos sofisticados com iluminação de cinema, veludo, brilho e estética editorial',
    theme: 'Natal · Mulher',
    badge: 'Editorial',
    subjectType: 'mulher',
    coverSrc: '/images/christmas/natal-mulher-bola-gigante-casaco.jpg',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_NATAL_SCENES.filter((s) => s.subjectType === 'mulher'),
    updatedAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'album-natal-bebe',
    slug: 'bebe-primeiro-natal',
    title: 'Bebê · Meu Primeiro Natal',
    subtitle: 'Ensaios infantis delicados adaptados automaticamente para menino ou menina',
    theme: 'Natal · Bebê',
    badge: 'Menino & Menina',
    subjectType: 'bebe',
    coverSrc: '/images/christmas/natal-bebe-negro-meu-primeiro-natal.jpg',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_NATAL_SCENES.filter((s) => s.subjectType === 'bebe'),
    updatedAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'album-ano-novo',
    slug: 'ano-novo-reveillon',
    title: 'Ano Novo & Réveillon',
    subtitle: 'Pronto para subir suas referências de fogos, champanhe, praia e looks brancos',
    theme: 'Ano Novo',
    badge: 'Rascunho',
    subjectType: 'produto',
    coverSrc: '',
    showInEstudio: true,
    showInChat: true,
    isPublished: false,
    isBuiltIn: true,
    scenes: [],
    updatedAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'album-verao-produtos',
    slug: 'verao-lifestyle',
    title: 'Verão & Lifestyle de Produtos',
    subtitle: 'Pronto para subir cenas de sol, piscina, praia e campanhas comerciais de verão',
    theme: 'Verão',
    badge: 'Rascunho',
    subjectType: 'produto',
    coverSrc: '',
    showInEstudio: true,
    showInChat: true,
    isPublished: false,
    isBuiltIn: true,
    scenes: [],
    updatedAt: '2026-12-07T00:00:00.000Z',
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
