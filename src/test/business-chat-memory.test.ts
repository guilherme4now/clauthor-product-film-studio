import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generalChatRequestSchema } from '@/lib/chat/general-assistant';

const mocks = vi.hoisted(() => ({
  project: vi.fn(),
  dna: vi.fn(),
  slots: vi.fn(),
  query: vi.fn(),
  website:vi.fn(), identity:vi.fn(), mockups:vi.fn(),
}));
vi.mock('@/lib/brand-launch/supabase-repository.server', () => ({
  getServerBrandRepository: () => ({ getProject: mocks.project, getBrandDna: mocks.dna,getWebsite:mocks.website,getVisualIdentity:mocks.identity,listMockups:mocks.mockups }),
}));
vi.mock('@/lib/branding/brand-project-media.server', () => ({ listBrandProjectMediaSlots: mocks.slots }));
vi.mock('@/lib/knowledge/knowledge-service.server', () => ({ clauthorKnowledgeService: { queryKnowledge: mocks.query } }));
import { resolveBusinessChatMemory } from '@/lib/chat/business-context.server';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.project.mockResolvedValue({ userId: 'alice', title: 'Café' });
  mocks.dna.mockResolvedValue({
    name: 'Café', version: 2, segment: 'Cafeteria', audience: 'Clientes do bairro',
    colorPalette: [{ name: 'Verde', role: 'primary', hex: '#123456' }],
    typography: { headings: 'Inter', body: 'Inter' }, usageRules: [],
  });
  mocks.slots.mockResolvedValue(['product']);
  mocks.website.mockResolvedValue({published:true,publishedRevision:{published:true}});
  mocks.identity.mockResolvedValue({});
  mocks.mockups.mockResolvedValue([{},{}]);
  mocks.query.mockResolvedValue({ found: true, compiledContext: 'Catálogo vinculado' });
});

describe('owner verified business chat memory', () => {
  it('reads saved DNA and the scoped library without passing private image URLs', async () => {
    const memory = await resolveBusinessChatMemory('alice', 'Qual é o público?', 'cafe');
    expect(mocks.project).toHaveBeenCalledWith('alice', 'cafe');
    expect(mocks.dna).toHaveBeenCalledWith('alice', 'cafe');
    expect(mocks.query).toHaveBeenCalledWith('alice', expect.objectContaining({
      projectId: 'cafe', strictScope: true, recordUsage: false, useEmbeddings: false,
    }));
    expect(memory.brandContext).toEqual({ brandName: 'Café', primaryColor: '#123456' });
    expect(memory.projectContext).toContain('Clientes do bairro');
    expect(memory.projectContext).toContain('Foto do produto');
    expect(memory.projectContext).toContain('publicado; alterações em rascunho');
    expect(memory.projectContext).toContain('"mockups":2');
    expect(memory.knowledgeContext).toBe('Catálogo vinculado');
  });
  it('denies a project belonging to a different owner before loading any assets', async () => {
    mocks.project.mockResolvedValue({ userId: 'bob', title: 'Outra marca' });
    await expect(resolveBusinessChatMemory('alice', 'briefing', 'other')).rejects.toThrow('não está disponível');
    expect(mocks.dna).not.toHaveBeenCalled();
    expect(mocks.slots).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it('does not guess a project when no business is selected; library failure is explicit', async () => {
    mocks.query.mockRejectedValue(new Error('offline'));
    const memory = await resolveBusinessChatMemory('alice', 'Oi');
    expect(mocks.project).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledWith('alice', expect.objectContaining({ projectId: null, strictScope: true }));
    expect(memory).toEqual({ knowledgeUnavailable: true });
  });
  it('rejects malformed project IDs at the server-function boundary', () => {
    expect(generalChatRequestSchema.safeParse({ message: 'olá', brandProjectId: '../bob' }).success).toBe(false);
    expect(generalChatRequestSchema.safeParse({ message: 'olá', brandProjectId: 'cafe-123' }).success).toBe(true);
  });
});
