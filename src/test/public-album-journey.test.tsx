import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StudioHero } from '@/components/studio/studio-hero';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import { hasCompleteAlbumSelection, loadSharedAlbumSelection, saveSharedAlbumSelection } from '@/lib/studio/album-selection-store';
import { loadOnboardingSession, saveStudioAlbumDraft } from '@/lib/onboarding/unified-session';
import type { StudioAlbum, StudioAlbumScene } from '@/lib/studio/albums-catalog';

vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/studio/albums-catalog.functions', () => ({ getPublishedStudioAlbums: vi.fn() }));
vi.mock('@/lib/studio/photo-validation.functions', () => ({ validateStudioPhoto: vi.fn() }));
vi.mock('@/lib/i18n/provider', () => ({ useI18n: () => ({ locale: 'pt' }) }));
vi.mock('@/components/studio/studio-tour', () => ({ StudioTour: () => null }));
vi.mock('@/components/landing/clay-motion', () => ({ ClayScrollTrack: () => null }));

const albumId = 'album-pets';
const scenes: StudioAlbumScene[] = Array.from({ length: 18 }, (_, i) => ({
  id: `scene-${i + 1}`,
  title: `${i + 1} christmas pet fcd67cb9b8e7061598f4cfa9b1377054`,
  alt: 'Pet no Natal',
  src: `/images/test-${i + 1}.webp`,
  swapPrompt: 'Preserve the reference pet.',
  subjectType: 'pet',
  referenceSpecies: i % 2 === 0 ? 'dog' : 'cat',
  categories: ['pet'],
}));
const album: StudioAlbum = {
  id: albumId, slug: 'pets', title: 'Álbum de Pets', subtitle: 'Ensaio natalino',
  theme: 'Natal', subjectType: 'pet', coverSrc: scenes[0].src,
  showInEstudio: true, showInChat: true, isPublished: true, scenes,
  updatedAt: '2026-12-24T00:00:00Z',
};
const refs = scenes.map(scene => ({ ...scene, albumId }));
const savedPhoto = 'data:image/jpeg;base64,TESTPHOTO';

function seedSelection(count: number) {
  const selectedScenes = refs.slice(0, count);
  saveSharedAlbumSelection({ albumId, selectedSceneIds: selectedScenes.map(x => x.id), selectedScenes });
}

describe('Public album: exactly 15 references, photo, login, then checkout', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.mocked(getPublishedStudioAlbums).mockClear();
    vi.mocked(getPublishedStudioAlbums).mockResolvedValue({ ok: true, albums: [album] } as Awaited<ReturnType<typeof getPublishedStudioAlbums>>);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });
  afterEach(cleanup);

  it('rejects fewer, more, duplicate, blank or cross-album references', () => {
    expect(hasCompleteAlbumSelection(refs.slice(0, 14), albumId)).toBe(false);
    expect(hasCompleteAlbumSelection(refs.slice(0, 15), albumId)).toBe(true);
    expect(hasCompleteAlbumSelection(refs.slice(0, 16), albumId)).toBe(false);
    expect(hasCompleteAlbumSelection([...refs.slice(0, 14), refs[0]], albumId)).toBe(false);
    expect(hasCompleteAlbumSelection([...refs.slice(0, 14), { ...refs[14], id: '' }], albumId)).toBe(false);
    expect(hasCompleteAlbumSelection([...refs.slice(0, 14), { ...refs[14], albumId: 'other' }], albumId)).toBe(false);
  });

  it('blocks the photo step until 15 and displays the gallery before it', async () => {
    seedSelection(14);
    const { container } = render(<StudioHero scope="christmas" albumSlug="pets-natal" />);
    await screen.findByRole('button', { name: 'Cenário 15' });
    expect(screen.getByRole('button', { name: /Falta 1 referência/ })).toBeDisabled();
    expect(container.querySelector('#etapa-sua-foto')).toBeNull();
    expect(screen.queryByText('Tudo pronto')).not.toBeInTheDocument();
    expect(screen.queryByText(/fcd67cb9b8e7061598f4cfa9b1377054/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Já escolhi/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cenário 15' }));
    expect(await screen.findByRole('button', { name: 'Enviar minha foto' })).toBeEnabled();
    const gallery = container.querySelector('#galeria')!;
    const upload = container.querySelector('#etapa-sua-foto')!;
    expect(upload).not.toBeNull();
    expect(gallery.compareDocumentPosition(upload) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('navigation', { name: 'Progresso da criação do álbum' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Escolher da galeria' })).toBeEnabled();
    expect(getPublishedStudioAlbums).toHaveBeenCalledTimes(1);
  });

  it('reuses the same paid journey for a custom Admin page and displays its configured content', async () => {
    const custom = { ...album, slug: 'ensaio-verao-personalizado', title: 'Ensaio de Verão', subtitle: 'Fotos exclusivas na praia', theme: 'Verão' };
    vi.mocked(getPublishedStudioAlbums).mockResolvedValue({ ok: true, albums: [custom] });
    const { container } = render(<StudioHero scope="general" albumSlug={custom.slug} />);
    expect(await screen.findByRole('heading', { name: /Ensaio de Verão/ })).toBeInTheDocument();
    expect(screen.getByText('Fotos exclusivas na praia')).toBeInTheDocument();
    expect(container.querySelector('#etapa-sua-foto')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar 15 cenas automaticamente' }));
    expect(await screen.findByRole('button', { name: 'Enviar minha foto' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Cenário 15' }));
    expect(screen.getByRole('button', { name: /Falta 1 referência/ })).toBeDisabled();
    expect(container.querySelector('#etapa-sua-foto')).toBeNull();
  });

  it('keeps the uploaded photo when a reference is removed, completed or replaced', async () => {
    seedSelection(15);
    saveStudioAlbumDraft({
      albumId, publicAlbumSlug: 'pets-natal', stage: 'config', typeId: 'pet',
      typeTitle: album.title, imageCount: 15, uploadedImageDataUrl: savedPhoto, uploadedImageName: 'test.jpg',
    });
    const { container } = render(<StudioHero scope="christmas" albumSlug="pets-natal" />);
    expect(await screen.findByAltText('Sua foto enviada')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Cenário 3' }));
    expect(container.querySelector('#etapa-sua-foto')).toBeNull();
    expect(screen.getByRole('button', { name: /Falta 1 referência/ })).toBeDisabled();
    expect(loadOnboardingSession().albumDraft?.uploadedImageDataUrl).toBe(savedPhoto);

    fireEvent.click(screen.getByRole('button', { name: 'Completar 15 referências' }));
    expect(await screen.findByAltText('Sua foto enviada')).toBeInTheDocument();
    expect(loadSharedAlbumSelection().selectedSceneIds.slice(0, 2)).toEqual(['scene-1', 'scene-2']);
    expect(loadSharedAlbumSelection().selectedSceneIds).toHaveLength(15);

    fireEvent.click(screen.getByRole('button', { name: 'Cenário 16' }));
    const replacement = await screen.findByRole('dialog', { name: 'Qual referência deseja substituir?' });
    fireEvent.click(within(replacement).getByRole('button', { name: 'Substituir Cenário 2' }));
    await waitFor(() => expect(loadSharedAlbumSelection().selectedSceneIds[1]).toBe('scene-16'));
    expect(loadSharedAlbumSelection().selectedSceneIds).toHaveLength(15);
    expect(loadSharedAlbumSelection().selectedSceneIds).not.toContain('scene-2');
    expect(loadOnboardingSession().albumDraft?.uploadedImageDataUrl).toBe(savedPhoto);
    expect(screen.getByRole('button', { name: 'Continuar para meu álbum' })).toBeEnabled();
  });
});
