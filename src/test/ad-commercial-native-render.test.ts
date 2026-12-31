import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(), writeJson: vi.fn(), downloadBinary: vi.fn(), startVideo: vi.fn(), synthesize: vi.fn(), generateJson: vi.fn(),
}));
vi.mock('@/lib/ai/providers.server', () => ({
  storageProvider: { readJson: mocks.readJson, writeJson: mocks.writeJson, downloadBinary: mocks.downloadBinary },
  videoGenerationProvider: { startVideo: mocks.startVideo },
  speechProvider: { synthesize: mocks.synthesize },
  getProvidersAvailability: vi.fn(), textAIProvider: {generateJson:mocks.generateJson}, visionAIProvider: {},
}));
vi.mock('@/lib/knowledge/knowledge-service.server', () => ({ clauthorKnowledgeService: {} }));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'admin' } }) }) }) }),
      insert: async () => ({ error: null }),
    }),
  }),
}));
import { clauthorAdCreativeService } from '@/lib/ad-studio/ad-creative-service.server';
import type { AdProject } from '@/lib/ad-studio/types';

const project = {
  id: 'project-a', userId: 'owner-a', quickCommercial: true,
  productImagePath: 'owner-a/product.png',
  briefing: {
    formatId: 'reels', durationSeconds: 8, quality: { status: 'aprovado' },
    voiceover: 'Experimente a fragrância.', videoPrompts: ['Show the original product.'],
  },
  videoJob: { status: 'failed', voiceoverAudioDataUrl: 'data:audio/wav;base64,OLD' },
} as unknown as AdProject;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.readJson.mockResolvedValue({ projects: [project], customPresets: [] });
  mocks.downloadBinary.mockResolvedValue({ bytes: Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), contentType: 'image/png' });
  mocks.startVideo.mockResolvedValue({ ok: true, jobId: 'native-job', model: 'google/veo-3.1-fast', provider: 'Veo' });
});

describe('Product commercial rendering', () => {
  it('requests Brazilian Portuguese for the customer-facing briefing and English only for technical video prompts', async () => {
    mocks.generateJson.mockResolvedValue({ok:true,data:{adName:'Essência da presença', productName:'Perfume', concept:'Luz e textura', hook:'Veja o frasco', voiceover:'Experimente a fragrância.', cta:'Conheça o perfume',videoPrompts:['Show the product.']}});
    const result=await clauthorAdCreativeService.generateBriefing('owner-a',{prompt:'Criar comercial de perfume',quickCommercial:true,durationSeconds:8,formatId:'reels'});
    expect(result.ok).toBe(true);
    expect(mocks.generateJson).toHaveBeenCalledWith(expect.objectContaining({
      systemPrompt:expect.stringContaining('Escreva TODOS os campos de texto destinados ao cliente em português do Brasil'),
      userPrompt:expect.stringContaining('Somente os prompts técnicos de vídeo são em inglês'),
    }));
    if(result.ok) expect(result.project.briefing).toMatchObject({adName:'Essência da presença',voiceover:'Experimente a fragrância.',videoPrompts:['Show the product.']});
  });
  it('requests eight seconds with native narration and removes obsolete standalone audio', async () => {
    const res = await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a',{generateVoiceover:true});
    expect(res.ok).toBe(true);
    expect(mocks.startVideo).toHaveBeenCalledWith(expect.objectContaining({
      durationSeconds: 8, aspectRatio: '9:16', preferVeo: true,
      prompt: expect.stringContaining('Experimente a fragrância.'),
      productImage: expect.objectContaining({mimeType:'image/png'}),
    }));
    expect(mocks.synthesize).not.toHaveBeenCalled();
    expect(res.project?.videoJob).toMatchObject({status:'processing', voiceoverAudioDataUrl:null, jobId:'native-job'});
  });
  it('does not create a standalone audio clip when native video initiation fails', async () => {
    mocks.startVideo.mockResolvedValue({ok:false,code:'provider_error',error:'Falha no motor'});
    const res = await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a',{generateVoiceover:true});
    expect(res.ok).toBe(false);
    expect(mocks.synthesize).not.toHaveBeenCalled();
    expect(res.project?.videoJob).toMatchObject({status:'failed', voiceoverAudioDataUrl:null});
  });
});
