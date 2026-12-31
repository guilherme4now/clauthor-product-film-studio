import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(), writeJson: vi.fn(), downloadBinary: vi.fn(), startVideo: vi.fn(), synthesize: vi.fn(), pollVideo:vi.fn(), debit:vi.fn(), admin:vi.fn(), downloadVideo:vi.fn(),
}));
vi.mock('@/lib/ai/providers.server', () => ({
  storageProvider: { readJson: mocks.readJson, writeJson: mocks.writeJson, downloadBinary: mocks.downloadBinary },
  videoGenerationProvider: { startVideo: mocks.startVideo, pollVideo:mocks.pollVideo, downloadCompletedVideo:mocks.downloadVideo },
  speechProvider: { synthesize: mocks.synthesize },
  getProvidersAvailability: vi.fn(), textAIProvider: {}, visionAIProvider: {},
}));
vi.mock('@/lib/billing/atomic-billing.server',()=>({applyBillingDelta:mocks.debit}));
vi.mock('@/lib/knowledge/knowledge-service.server', () => ({ clauthorKnowledgeService: {} }));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: mocks.admin }) }) }),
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
  mocks.admin.mockResolvedValue({data:{role:"admin"}});
  mocks.readJson.mockResolvedValue({ projects: [project], customPresets: [] });
  mocks.downloadBinary.mockResolvedValue({ bytes: Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), contentType: 'image/png' });
  mocks.startVideo.mockResolvedValue({ ok: true, jobId: 'native-job', model: 'google/veo-3.1-fast', provider: 'Veo' });
});

describe('Product commercial rendering', () => {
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

describe('Safe commercial credit and status reconciliation',()=>{
  const charged = {...project,videoJob:{status:'processing' as const,jobId:'job',attemptId:'ad:attempt',creditsCharged:3,creditsRefunded:false}};
  it('never starts a duplicate paid render if the reservation is already registered',async()=>{
    mocks.admin.mockResolvedValue({data:null});
    mocks.debit.mockResolvedValue({duplicate:true,verified:true,credits:7});
    const res=await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a');
    expect(res.ok).toBe(false); expect(mocks.startVideo).not.toHaveBeenCalled();
    expect(mocks.debit).toHaveBeenCalledWith(expect.objectContaining({event:'ad_video_credit_debit',credits:-3}));
  });
  it('does not start without confirmed atomic billing',async()=>{
    mocks.admin.mockResolvedValue({data:null});
    mocks.debit.mockRejectedValue(new Error('invalid_billing_event'));
    const res=await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a');
    expect(res.ok).toBe(false); expect(mocks.startVideo).not.toHaveBeenCalled();
  });
  it('keeps an unavailable status from triggering refunds or new rendering',async()=>{
    mocks.readJson.mockResolvedValue({projects:[charged]});
    mocks.pollVideo.mockResolvedValue({status:'unavailable',error:'network',jobId:'job'});
    expect(await clauthorAdCreativeService.pollVideoJob('owner-a','project-a')).toMatchObject({ok:false});
    expect(mocks.debit).not.toHaveBeenCalled(); expect(mocks.writeJson).not.toHaveBeenCalled();
    expect((await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a')).ok).toBe(false);
    expect(mocks.startVideo).not.toHaveBeenCalled();
  });
  it('labels a failed refund pending, not refunded, and blocks another debit',async()=>{
    mocks.readJson.mockResolvedValue({projects:[charged]});
    mocks.pollVideo.mockResolvedValue({status:'failed',error:'render rejected',jobId:'job'});
    mocks.debit.mockRejectedValue(new Error('offline'));
    const res=await clauthorAdCreativeService.pollVideoJob('owner-a','project-a');
    expect(res.ok && res.project.videoJob).toMatchObject({status:'failed',creditsRefunded:false,errorMessage:expect.stringContaining('Estorno pendente')});
    expect(mocks.debit).toHaveBeenCalledWith({userId:'owner-a',event:'ad_video_credit_refund',detail:'ad:attempt',credits:3});
    if(res.ok) mocks.readJson.mockResolvedValue({projects:[res.project]});
    expect((await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a')).ok).toBe(false);
    expect(mocks.startVideo).not.toHaveBeenCalled();
  });
  it('confirms the same refund operation only after a verified result',async()=>{
    mocks.readJson.mockResolvedValue({projects:[charged]});
    mocks.pollVideo.mockResolvedValue({status:'failed',error:'provider failure',jobId:'job'});
    mocks.debit.mockResolvedValue({duplicate:true,verified:true,credits:10});
    const res=await clauthorAdCreativeService.pollVideoJob('owner-a','project-a');
    expect(res.ok && res.project.videoJob).toMatchObject({status:'failed',creditsRefunded:true});
  });
  it('does not refund a completed render when the file download fails',async()=>{
    mocks.readJson.mockResolvedValue({projects:[charged]});
    mocks.pollVideo.mockResolvedValue({status:'completed',jobId:'job'});
    mocks.downloadVideo.mockRejectedValue(new Error('temporary storage outage'));
    expect(await clauthorAdCreativeService.pollVideoJob('owner-a','project-a')).toMatchObject({ok:false,error:expect.stringContaining('vídeo foi gerado')});
    expect(mocks.debit).not.toHaveBeenCalled();expect(mocks.writeJson).not.toHaveBeenCalled();
  });
});
