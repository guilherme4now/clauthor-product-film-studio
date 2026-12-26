import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AdminAlbumsPanel } from '@/components/admin/admin-albums-panel';
import { getAdminStudioAlbums, upsertStudioAlbum } from '@/lib/studio/albums-catalog.functions';
import { allocatePublicAlbumSlug, describePublicAlbumPage, selectPublicAlbumRoute } from '@/lib/studio/public-album-route';
import type { StudioAlbum } from '@/lib/studio/albums-catalog';

vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/studio/albums-catalog.functions', () => ({
  getAdminStudioAlbums: vi.fn(), upsertStudioAlbum: vi.fn(), deleteStudioAlbum: vi.fn(),
  deleteStudioAlbumScene: vi.fn(), uploadStudioAlbumScene: vi.fn(), updateStudioAlbumScene: vi.fn(),
  suggestStudioScenePrompt: vi.fn(),
}));

const makeAlbum = (count = 15, overrides: Partial<StudioAlbum> = {}): StudioAlbum => ({
  id: 'album-verao-retrato', slug: 'verao-retrato', title: 'Retratos de Verão', subtitle: 'Fotos ao ar livre',
  theme: 'Verão', subjectType: 'mulher', coverSrc: '/ref-1.webp', showInEstudio: true,
  showInChat: false, isPublished: false, updatedAt: '', scenes: Array.from({ length: count }, (_, i) => ({
    id: `ref-${i + 1}`, title: `Referência ${i + 1}`, alt: 'Retrato', src: `/ref-${i + 1}.webp`,
    subjectType: 'mulher', swapPrompt: 'Preserve identity', categories: ['Verão'],
  })), ...overrides,
});

describe('Admin album pages', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(cleanup);

  it('allocates stable individual URLs without shadowing campaigns or existing albums', () => {
    const existing = makeAlbum();
    expect(allocatePublicAlbumSlug('Pets Natal', [])).toBe('pets-natal-2');
    expect(allocatePublicAlbumSlug('Verão Retrato', [existing])).toBe('verao-retrato-2');
    expect(allocatePublicAlbumSlug('Ano Novo', [])).toBe('ano-novo-2');
    expect(allocatePublicAlbumSlug('Retratos Corporativos', [])).toBe('retratos-corporativos');
    const repeated = makeAlbum(15, { id: 'another', isPublished: true });
    expect(describePublicAlbumPage(existing, [existing, repeated]).path).toBe('/album/album-verao-retrato');
    expect(selectPublicAlbumRoute([{...existing, isPublished: true}, repeated], existing.slug)).toEqual([]);
    expect(selectPublicAlbumRoute([{...existing, isPublished: true}, repeated], existing.id).map(a => a.id)).toEqual([existing.id]);
    expect(selectPublicAlbumRoute([existing], existing.slug)).toEqual([]);
  });

  it('counts only distinct, usable references of the album subject', () => {
    const album = makeAlbum(13);
    album.scenes.push({ ...album.scenes[0] }, { ...album.scenes[1], id: 'duplicate-src' }, { ...album.scenes[2], id: 'wrong-type', src: '/other.webp', subjectType: 'homem' });
    expect(describePublicAlbumPage(album, [album]).references).toHaveLength(13);
  });

  it('creates a draft with a public URL and includes the previously omitted woman/man subject options', async () => {
    const initial = makeAlbum(14);
    const created = makeAlbum(0, { id: 'album-dia-das-maes-123', slug: 'dia-das-maes', title: 'Dia das Mães', theme: 'Dia das Mães' });
    vi.mocked(getAdminStudioAlbums).mockResolvedValue({ ok: true, albums: [initial] });
    vi.mocked(upsertStudioAlbum).mockResolvedValue({ ok: true, album: created, albums: [initial, created] });
    render(<AdminAlbumsPanel />);
    const create = await screen.findByRole('button', { name: 'Criar página de álbum' });
    await waitFor(() => expect(create).toBeEnabled());
    fireEvent.click(create);
    fireEvent.change(screen.getByLabelText('Nome do álbum'), { target: { value: 'Dia das Mães' } });
    fireEvent.change(screen.getByLabelText('Tema / Categoria'), { target: { value: 'Dia das Mães' } });
    const subject = screen.getByLabelText('Tipo de substituição (prompt)');
    expect(within(subject).getByRole('option', { name: 'Homem' })).toBeInTheDocument();
    fireEvent.change(subject, { target: { value: 'mulher' } });
    expect(screen.getByText('/album/dia-das-maes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    await waitFor(() => expect(upsertStudioAlbum).toHaveBeenCalledWith({ data: expect.objectContaining({ title: 'Dia das Mães', subjectType: 'mulher', isPublished: false }) }));
    expect(await screen.findByText(/Rascunho "Dia das Mães" salvo/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publicar página' })).toBeDisabled();
    expect(screen.queryByRole('link', { name: 'Abrir página pública' })).not.toBeInTheDocument();
  });

  it('blocks publication under 15 and publishes a complete album, retaining its chat setting', async () => {
    const draft = makeAlbum(14);
    const ready = makeAlbum(15);
    const published = { ...ready, isPublished: true };
    vi.mocked(getAdminStudioAlbums).mockResolvedValueOnce({ ok: true, albums: [draft] }).mockResolvedValueOnce({ ok: true, albums: [ready] });
    vi.mocked(upsertStudioAlbum).mockResolvedValue({ ok: true, album: published, albums: [published] });
    render(<AdminAlbumsPanel />);
    expect(await screen.findByRole('button', { name: 'Publicar página' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizar' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publicar página' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Publicar página' }));
    await waitFor(() => expect(upsertStudioAlbum).toHaveBeenCalledWith({ data: expect.objectContaining({ id: ready.id, isPublished: true, showInEstudio: true, showInChat: false, publishPublicPage: true }) }));
    expect(await screen.findByRole('link', { name: 'Abrir página pública' })).toHaveAttribute('href', '/album/verao-retrato');
    expect(screen.getByRole('button', { name: 'Copiar link' })).toBeEnabled();
    expect(screen.getByText('Disponível para venda')).toBeInTheDocument();
  });
});
