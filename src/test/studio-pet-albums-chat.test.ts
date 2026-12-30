import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BUILTIN_NATAL_SCENES,
  BUILTIN_PET_SCENES,
  BUILTIN_STUDIO_ALBUMS,
  PET_ALBUM_ID,
  buildDefaultSwapPrompt,
  filterPublishedAlbums,
  mergeStudioAlbums,
  slugifyAlbumTitle,
  type StudioAlbum,
  type StudioAlbumsStore,
} from '@/lib/studio/albums-catalog';
import {
  buildChatTeamCatalog,
  buildTeamArrivalMessage,
  detectInfluencerIntent,
  detectPetAlbumIntent,
  detectReelsStudioIntent,
  detectStudioAlbumIntent,
} from '@/lib/chat/chat-teams';
import { resolveAdminTab } from '@/lib/admin/admin-metrics';

describe('Álbum de Pets (Gato & Cachorro) + Catálogo Admin de Álbuns', () => {
  it('inclui 18 cenas exclusivas de pets (sem imagens repetidas) em public/images/pets com prompts para gato e cachorro', () => {
    expect(BUILTIN_PET_SCENES).toHaveLength(18);

    const seenSrcs = new Set<string>();
    const seenIds = new Set<string>();

    for (const scene of BUILTIN_PET_SCENES) {
      expect(seenIds.has(scene.id), `ID duplicado: ${scene.id}`).toBe(false);
      expect(seenSrcs.has(scene.src), `Imagem repetida: ${scene.src}`).toBe(false);
      seenIds.add(scene.id);
      seenSrcs.add(scene.src);

      const diskPath = path.resolve(process.cwd(), 'public', scene.src.replace(/^\/+/, ''));
      expect(fs.existsSync(diskPath), `Imagem ausente: ${diskPath}`).toBe(true);
      expect(scene.subjectType).toBe('pet');
      expect(scene.petSpecies).toBe('both');
      expect(scene.swapPrompt.length).toBeGreaterThan(120);
      expect(scene.swapPrompt.toLowerCase()).toContain('dog');
      expect(scene.swapPrompt.toLowerCase()).toContain('cat');
    }
  });

  it('inclui os 42 cenários exclusivos de produtos e criativos no Álbum de Natal em public/images/christmas com prompts sob medida', () => {
    const productScenes = BUILTIN_NATAL_SCENES.filter((s) => s.subjectType === 'produto');
    expect(productScenes).toHaveLength(42);

    const seenSrcs = new Set<string>();
    const seenIds = new Set<string>();

    for (const scene of productScenes) {
      expect(seenIds.has(scene.id), `ID duplicado: ${scene.id}`).toBe(false);
      expect(seenSrcs.has(scene.src), `Imagem repetida: ${scene.src}`).toBe(false);
      seenIds.add(scene.id);
      seenSrcs.add(scene.src);

      expect(scene.src.startsWith('/images/christmas/natal-produto-')).toBe(true);
      const diskPath = path.resolve(process.cwd(), 'public', scene.src.replace(/^\/+/, ''));
      expect(fs.existsSync(diskPath), `Imagem ausente: ${diskPath}`).toBe(true);
      expect(scene.categories).toContain('Produtos');
      expect(scene.categories).toContain('Natal');
      expect(scene.swapPrompt.length).toBeGreaterThan(140);
      expect(scene.swapPrompt).toContain('EXACT product from Image 2');
    }

    const santaLap = BUILTIN_NATAL_SCENES.find((s) => s.id === 'natal-familia-colo-papai-noel');
    expect(santaLap).toBeDefined();
    expect(santaLap?.subjectType).toBe('familia');
    const santaLapPath = path.resolve(process.cwd(), 'public', santaLap!.src.replace(/^\/+/, ''));
    expect(fs.existsSync(santaLapPath)).toBe(true);
  });

  it('gera prompts automáticos prontos para pets (gato e cachorro) e produtos', () => {
    const petPrompt = buildDefaultSwapPrompt({
      title: 'Pet na Praia',
      subjectType: 'pet',
      theme: 'Verão',
      petSpecies: 'both',
    });
    expect(petPrompt).toContain('dog or cat');
    expect(petPrompt).toContain('Pet na Praia');

    const productPrompt = buildDefaultSwapPrompt({
      title: 'Perfume no Gelo',
      subjectType: 'produto',
      theme: 'Luxo',
    });
    expect(productPrompt).toContain('EXACT product');
    expect(productPrompt).toContain('Perfume no Gelo');
  });

  it('mescla álbuns criados no Admin com os nativos e filtra por /estudio e Chat', () => {
    const customAlbum: StudioAlbum = {
      id: 'album-pascoa-2026',
      slug: slugifyAlbumTitle('Álbum de Páscoa'),
      title: 'Álbum de Páscoa',
      subtitle: 'Cenários de Páscoa para pets e produtos',
      theme: 'Páscoa',
      badge: 'Novo',
      subjectType: 'pet',
      coverSrc: 'https://example.supabase.co/pascoa-1.jpg',
      showInEstudio: true,
      showInChat: true,
      isPublished: true,
      scenes: [
        {
          id: 'scene-pascoa-1',
          title: 'Coelhinho na Cesta',
          alt: 'Pet dentro de cesta de Páscoa',
          src: 'https://example.supabase.co/pascoa-1.jpg',
          swapPrompt: 'Replace ONLY the pet with the exact pet (dog or cat) from Image 2.',
          subjectType: 'pet',
          petSpecies: 'both',
          categories: ['Páscoa', 'Pets'],
        },
      ],
      updatedAt: '2026-12-02T00:00:00.000Z',
    };

    const draftAlbum: StudioAlbum = {
      ...customAlbum,
      id: 'album-rascunho',
      title: 'Rascunho Secreto',
      isPublished: false,
    };

    const store: StudioAlbumsStore = {
      version: 1,
      albums: [customAlbum, draftAlbum],
      deletedAlbumIds: [],
      deletedSceneIds: [],
    };

    const merged = mergeStudioAlbums(store, BUILTIN_STUDIO_ALBUMS);
    expect(merged.some((a) => a.id === PET_ALBUM_ID)).toBe(true);
    expect(merged.some((a) => a.id === 'album-pascoa-2026')).toBe(true);

    const estudioVisible = filterPublishedAlbums(merged, 'estudio');
    expect(estudioVisible.some((a) => a.id === 'album-pascoa-2026')).toBe(true);
    expect(estudioVisible.some((a) => a.id === 'album-rascunho')).toBe(false);

    const chatVisible = filterPublishedAlbums(merged, 'chat');
    expect(chatVisible.some((a) => a.id === 'album-pascoa-2026')).toBe(true);

    // Custom published albums also surface automatically in the Chat Team Selector
    const chatCatalog = buildChatTeamCatalog([], false, chatVisible);
    expect(chatCatalog.some((t) => t.albumId === 'album-pascoa-2026')).toBe(true);
  });

  it('detecta intenções no Chat (Pets, Influencer, Reels, Estúdio) e monta mensagem intuitiva de chegada do time', () => {
    expect(detectPetAlbumIntent('Quero criar um álbum de pets com meu gato')).toBe(true);
    expect(detectPetAlbumIntent('Colocar meu cachorro nessa foto de Natal')).toBe(true);
    expect(detectInfluencerIntent('Quero uma foto de um influencer com meu produto')).toBe(true);
    expect(detectInfluencerIntent('Quero um vídeo de influencer')).toBe(true);
    expect(detectInfluencerIntent('Quero um vídeo UGC')).toBe(true);
    expect(detectInfluencerIntent('UGC')).toBe(true);
    expect(detectInfluencerIntent('Quanto custa UGC?')).toBe(false);
    expect(detectInfluencerIntent('Faz uma influencer')).toBe(true);
    expect(detectInfluencerIntent('Quanto custa criar uma influencer?')).toBe(false);
    expect(detectInfluencerIntent('Não faz uma influencer')).toBe(false);
    expect(detectReelsStudioIntent('Quero criar Reels 9:16')).toBe(true);
    expect(detectStudioAlbumIntent('Quero o álbum de Natal para meu produto')).toBe(true);

    const petArrival = buildTeamArrivalMessage({
      name: 'Álbum de Pets',
      specialty: 'Gato e cachorro',
      mode: 'studio',
      albumId: PET_ALBUM_ID,
    });
    expect(petArrival).toContain('### Álbum de Pets');
    expect(petArrival).toContain('gato ou cachorro');
    expect(petArrival).toContain('1.');

    const adArrival = buildTeamArrivalMessage({
      name: 'Time Publicitário',
      specialty: 'Vídeos publicitários',
      mode: 'ad-team',
    });
    expect(adArrival).toContain('### Time Publicitário');
    expect(adArrival).toContain('1.');
  });

  it('resolve a nova aba albums no Admin', () => {
    expect(resolveAdminTab('albums')).toBe('albums');
  });

  it('recupera JSON da IA com cercas markdown, vírgulas extras e quebras de linha literais', async () => {
    const { parseLenientJson } = await import('@/lib/ai/providers.server');

    const fenced = 'Aqui está o JSON:\n```json\n{"adName": "Bleu Noir", "storyboard": [{"sceneNumber": 1,}],}\n```';
    const r1 = parseLenientJson<{ adName: string; storyboard: Array<{ sceneNumber: number }> }>(fenced);
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.data.adName).toBe('Bleu Noir');
      expect(r1.data.storyboard[0]?.sceneNumber).toBe(1);
    }

    const multilineString = '{"adName": "Perfume Luxo", "script": "Linha 1\nLinha 2"}';
    const r2 = parseLenientJson<{ adName: string; script: string }>(multilineString);
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.data.script).toContain('Linha 1');
      expect(r2.data.script).toContain('Linha 2');
    }
  });
});
