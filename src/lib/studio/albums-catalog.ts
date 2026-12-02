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
    id: 'pet-rena-neve-spitz',
    title: 'Rena na Neve · Estúdio Teal',
    alt: 'Pet sorridente sentado usando tiara de chifres de rena dourados de pelúcia e suéter vermelho natalino estampado com biscoitos de gengibre sobre fundo azul-petróleo com neve caindo.',
    src: '/images/pets/pet-rena-neve-spitz.jpg',
    swapPrompt:
      'Replace ONLY the dog in Image 1 with the exact pet (dog or cat) from Image 2, seated centered facing the camera. Dress the uploaded pet naturally in the exact red knit Christmas sweater with gingerbread men, snowmen and pine trees, and fit the plush golden reindeer antler headband gently around its head and ears (adapting naturally to either dog or cat ear anatomy). Preserve 100% of the uploaded pet’s real species, breed, coat color, fur texture, facial markings, eyes, nose and joyful expression. Keep the exact deep teal studio backdrop, falling snowflakes, dusting of snow on the floor and head, and crisp softbox studio lighting from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Estúdio'],
    width: 764,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-rena-neve-gato',
    title: 'Rena na Neve · Versão Felina',
    alt: 'Gato sentado de frente usando tiara de chifres de rena dourados de pelúcia e suéter vermelho de Natal com estampas festivas em fundo azul-petróleo nevado.',
    src: '/images/pets/pet-rena-neve-gato.jpg',
    swapPrompt:
      'Replace ONLY the tabby cat in Image 1 with the exact pet (cat or dog) from Image 2, sitting upright facing directly into the lens. Fit the red holiday sweater with gingerbread and snowman prints naturally on its torso and rest the golden plush reindeer antler headband cleanly over its head with fine snowflakes dusting the fur. Preserve 100% of the uploaded pet’s species, fur pattern, whiskers, eye color, ear shape and facial identity. Maintain the exact teal studio background, falling white snow particles, snow-dusted floor and crisp editorial lighting of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'cat',
    categories: ['Pets', 'Natal', 'Estúdio'],
    width: 815,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-rena-neve-dachshund',
    title: 'Rena na Neve · Porte Pequeno',
    alt: 'Cachorro salsicha usando tiara de chifres de rena dourados e suéter natalino vermelho estampado em estúdio azul-petróleo com neve caindo.',
    src: '/images/pets/pet-rena-neve-dachshund.jpg',
    swapPrompt:
      'Replace ONLY the dachshund in Image 1 with the exact pet (dog or cat) from Image 2, keeping a charming front-facing seated studio pose. Fit the red Christmas sweatshirt with gingerbread men and trees and the plush golden reindeer antler headband naturally to the uploaded pet’s body and head proportions (working seamlessly for both dogs and cats). Preserve exact coat colors, facial markings, eyes, ears and happy expression of Image 2. Keep the exact teal backdrop, falling snow particles, snow on the paws/floor and crisp studio lighting of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Estúdio'],
    width: 399,
    height: 501,
    isBuiltIn: true,
  },
  {
    id: 'pet-bolas-natal-gato',
    title: 'Mar de Bolas de Natal · Gato',
    alt: 'Close-up encantador de gatinho espiando bem no centro de um mar de bolas de Natal vermelhas, douradas e prateadas com glitter.',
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
    id: 'pet-bolas-natal-cachorro',
    title: 'Mar de Bolas de Natal · Cachorro',
    alt: 'Close-up editorial de cachorrinho espiando no centro de dezenas de bolas natalinas vermelhas, douradas com brilho e prateadas.',
    src: '/images/pets/pet-bolas-natal-cachorro.jpg',
    swapPrompt:
      'Replace ONLY the white fluffy dog peeking from the ornaments in Image 1 with the exact pet (dog or cat) from Image 2, framing its head, ears and curious face right in the center surrounded by glossy red, matte crimson, sparkling gold and silver Christmas baubles. Preserve 100% of the uploaded pet’s species, fur color, texture, nose, eyes and face shape. Keep the exact warm luxury lighting, metallic specular highlights, foreground blurred baubles and studio depth of field from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-bengalas-neve-gato',
    title: 'Alameda de Bengalas Doces · Gato',
    alt: 'Gato branco de pijama listrado vermelho e branco com punhos verdes e estrelinha luminosa na cabeça sentado em um caminho nevado de bengalas doces gigantes e presentes.',
    src: '/images/pets/pet-bengalas-neve-gato.jpg',
    swapPrompt:
      'Replace ONLY the white cat in Image 1 with the exact pet (cat or dog) from Image 2, seated gracefully in the center of the snowy candy-cane lane. Dress the uploaded pet in the exact red-and-white striped holiday pajama top with green cuffs and place the tiny warm-glowing golden star clip softly on top of its head between the ears. Preserve 100% of the uploaded pet’s species, coat colors, fur length, eyes and facial features. Keep the towering giant red-and-white candy canes arching overhead, red and kraft gift boxes, crushed peppermint snow path, warm fairy lights and dreamy snowy bokeh from Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'cat',
    categories: ['Pets', 'Natal', 'Editorial'],
    width: 571,
    height: 1024,
    isBuiltIn: true,
  },
  {
    id: 'pet-bengalas-neve-cachorro',
    title: 'Alameda de Bengalas Doces · Cachorro',
    alt: 'Cachorro usando pijama listrado vermelho e branco com punhos verdes e estrela brilhante na cabeça em uma alameda mágica de bengalas doces gigantes na neve.',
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
    title: 'Noite de Natal em Família · Gato',
    alt: 'Gato peludo com gorro de Papai Noel no centro de uma família sorridente usando pijamas xadrez vermelho diante da árvore iluminada e lareira.',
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
    id: 'pet-familia-pijama-cachorro',
    title: 'Noite de Natal em Família · Cachorro',
    alt: 'Cachorro sorridente de gorro natalino abraçado por uma família feliz de pijamas xadrez vermelho ao lado da árvore de Natal e lareira acesa.',
    src: '/images/pets/pet-familia-pijama-cachorro.jpg',
    swapPrompt:
      'Replace ONLY the cream fluffy dog in the center of Image 1 with the exact pet (dog or cat) from Image 2, lying cozily on the textured rug between the children wearing the classic red-and-white Santa hat. Preserve 100% of the uploaded pet’s real species, breed, fur pattern, facial features, eyes and happy expression while naturally integrating the children’s gentle embrace. Keep the exact smiling family in matching red tartan pajamas, warm fireplace glow, illuminated Christmas tree and festive home atmosphere of Image 1.',
    subjectType: 'pet',
    petSpecies: 'both',
    referenceSpecies: 'dog',
    categories: ['Pets', 'Natal', 'Família'],
    width: 1024,
    height: 571,
    isBuiltIn: true,
  },
  {
    id: 'pet-papai-noel-presentes',
    title: 'Pequeno Papai Noel · Saco de Presentes',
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

export const BUILTIN_NATAL_SCENES: StudioAlbumScene[] = GALLERY_ITEMS.map((item) => {
  const isProduct = item.categories.includes('Produtos');
  const subjectType: AlbumSubjectType = isProduct ? 'produto' : 'familia';
  return {
    id: item.id,
    title: item.title,
    alt: item.alt,
    src: item.src,
    swapPrompt: buildDefaultSwapPrompt({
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
    subtitle: 'Substitua pelo seu gato ou cachorro em cenários prontos de estúdio',
    theme: 'Pets',
    badge: 'Gato & Cachorro',
    subjectType: 'pet',
    coverSrc: '/images/pets/pet-rena-neve-spitz.jpg',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_PET_SCENES,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: NATAL_ALBUM_ID,
    slug: 'natal-produtos',
    title: 'Álbum de Natal & Produtos',
    subtitle: 'Campanhas natalinas de alto impacto para produtos, marcas e família',
    theme: 'Natal',
    badge: 'Sazonal',
    subjectType: 'produto',
    coverSrc: '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.png',
    showInEstudio: true,
    showInChat: true,
    isPublished: true,
    isBuiltIn: true,
    scenes: BUILTIN_NATAL_SCENES,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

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
        scenes: base.scenes.filter((s) => !deletedScenes.has(s.id)),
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

    const combinedScenes = [...customScenes, ...mergedBaseScenes];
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
    const activeScenes = album.scenes.filter((s) => !deletedScenes.has(s.id));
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
