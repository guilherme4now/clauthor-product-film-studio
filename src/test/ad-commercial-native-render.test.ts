import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  readJson: vi.fn(), writeJson: vi.fn(), downloadBinary: vi.fn(), startVideo: vi.fn(), synthesize: vi.fn(), generateJson: vi.fn(), pollVideo:vi.fn(), downloadVideo:vi.fn(), uploadBinary:vi.fn(), createSignedUrl:vi.fn(), withLock:vi.fn(), knowledge:vi.fn(), adminRole:true, balance:12, debitCalls:0,
}));
vi.mock('@/lib/ai/providers.server', () => ({
  storageProvider: { readJsonStrict: mocks.readJson, writeJson: mocks.writeJson, downloadBinary: mocks.downloadBinary, withExclusiveWrite:mocks.withLock, uploadBinary:mocks.uploadBinary,createSignedUrl:mocks.createSignedUrl },
  videoGenerationProvider: { startVideo: mocks.startVideo, pollVideo:mocks.pollVideo, downloadCompletedVideo:mocks.downloadVideo },
  speechProvider: { synthesize: mocks.synthesize },
  getProvidersAvailability: vi.fn(), textAIProvider: {generateJson:mocks.generateJson}, visionAIProvider: {},
}));
vi.mock('@/lib/knowledge/knowledge-service.server', () => ({ clauthorKnowledgeService: {getWorkspace:mocks.knowledge} }));
vi.mock('@/lib/backend/clients.server', () => ({
  createServiceClient: () => ({
    from: (table:string) => {
      if (table === 'company_profiles') return {
        select:()=>({eq:()=>({single:async()=>({data:{credits:mocks.balance}}),maybeSingle:async()=>({data:{credits:mocks.balance}})})}),
        update:({credits}:{credits:number})=>({eq:()=>({
          eq:(_field:string,current:number)=>({select:()=>({maybeSingle:async()=>{
            if (mocks.balance!==current) return {data:null};
            mocks.balance=credits; mocks.debitCalls++; return {data:{credits}};
          }})}),
          then:(resolve:(value:unknown)=>void)=>{mocks.balance=credits;resolve({error:null});}
        })}),
      };
      return {
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mocks.adminRole ? { role: 'admin' } : null }) }) }) }),
        insert: async () => ({ error: null }),
      };
    },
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
  mocks.adminRole=true; mocks.balance=12; mocks.debitCalls=0;
  let store = { projects: [structuredClone(project)], customPresets: [] };
  let queue: Promise<unknown> = Promise.resolve();
  mocks.withLock.mockImplementation((_path:string, action:()=>Promise<unknown>) => {
    const next = queue.then(action);
    queue = next.catch(()=>{});
    return next;
  });
  mocks.readJson.mockImplementation(async () => structuredClone(store));
  mocks.writeJson.mockImplementation(async (_path:string, value:typeof store) => {store=structuredClone(value);});
  mocks.createSignedUrl.mockImplementation(async (path:string)=>'https://example.test/'+path);
  mocks.knowledge.mockResolvedValue({signedUrls:{},products:[],brands:[]});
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
  it('serializes repeated approval requests and does not submit a second provider job', async () => {
    mocks.adminRole=false;
    const results = await Promise.all([
      clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a'),
      clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a'),
    ]);
    expect(results.every(r=>r.ok)).toBe(true);
    expect(mocks.startVideo).toHaveBeenCalledTimes(1);
    expect(mocks.debitCalls).toBe(1);
    expect(mocks.balance).toBe(9);
    expect(mocks.withLock).toHaveBeenCalledWith('owner-a/ad-studio/store.json',expect.any(Function));
  });
  it('preserves completed videos, without contacting the paid provider or overwriting the script',async()=>{
    const completed={...project,videoJob:{status:'completed',videoStoragePath:'owner-a/video.mp4'}};
    mocks.readJson.mockResolvedValue({projects:[completed],customPresets:[]});
    expect(await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a')).toMatchObject({ok:true,project:completed});
    expect(await clauthorAdCreativeService.saveProjectDraft('owner-a','project-a',project.briefing)).toBeNull();
    expect(mocks.startVideo).not.toHaveBeenCalled();
    expect(mocks.writeJson).not.toHaveBeenCalled();
  });
  it('does not overwrite projects when storage is temporarily unavailable',async()=>{
    mocks.readJson.mockRejectedValue(new Error('Dados indisponíveis'));
    await expect(clauthorAdCreativeService.generateBriefing('owner-a',{prompt:'Teste',quickCommercial:true})).rejects.toThrow('Dados indisponíveis');
    expect(mocks.generateJson).not.toHaveBeenCalled();
    expect(mocks.writeJson).not.toHaveBeenCalled();
  });
  it('loads only the scoped brand history and signs only its assets',async()=>{
    const a={...project,brandProjectId:'a'};
    const b={...project,id:'other',brandProjectId:'b',productImagePath:'owner-a/other.png'};
    const otherOwner={...project,id:'foreign',userId:'owner-b',brandProjectId:'a'};
    mocks.readJson.mockResolvedValue({projects:[a,b,otherOwner],customPresets:[]});
    const result=await clauthorAdCreativeService.getWorkspace('owner-a',{brandProjectId:'a'});
    expect(result.projects.map(p=>p.id)).toEqual(['project-a']);
    expect(mocks.createSignedUrl).toHaveBeenCalledTimes(1);
    expect(mocks.knowledge).not.toHaveBeenCalled();
  });
  it('keeps a completed provider job recoverable when the download is temporarily unavailable',async()=>{
    const running={...project,videoJob:{status:'processing',jobId:'job'}};
    mocks.readJson.mockResolvedValue({projects:[running],customPresets:[]});
    mocks.pollVideo.mockResolvedValue({status:'completed',jobId:'job'});
    mocks.downloadVideo.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({bytes:new Uint8Array([0,0,0,16,102,116,121,112,0,0,0,0,0,0,0,0]),contentType:'video/mp4'});
    const first=await clauthorAdCreativeService.pollVideoJob('owner-a','project-a');
    expect(first).toMatchObject({ok:true,project:{videoJob:{status:'processing',statusMessage:expect.stringContaining('entrega')}}});
    expect(mocks.writeJson).not.toHaveBeenCalled();
    const second=await clauthorAdCreativeService.pollVideoJob('owner-a','project-a');
    expect(second).toMatchObject({ok:true,project:{videoJob:{status:'completed'}}});
    expect(mocks.startVideo).not.toHaveBeenCalled();
  });
  it('rejects a non-MP4 response and does not report a delivered video',async()=>{
    mocks.readJson.mockResolvedValue({projects:[{...project,videoJob:{status:'processing',jobId:'job'}}],customPresets:[]});
    mocks.pollVideo.mockResolvedValue({status:'completed',jobId:'job',videoBytes:new TextEncoder().encode('<html>not a video</html>')});
    expect(await clauthorAdCreativeService.pollVideoJob('owner-a','project-a')).toMatchObject({ok:true,project:{videoJob:{status:'processing'}}});
    expect(mocks.uploadBinary).not.toHaveBeenCalled();
  });
  it('does not re-poll a terminal failed operation',async()=>{
    mocks.readJson.mockResolvedValue({projects:[{...project,videoJob:{status:'failed',jobId:'old'}}],customPresets:[]});
    expect(await clauthorAdCreativeService.pollVideoJob('owner-a','project-a')).toMatchObject({ok:true,project:{videoJob:{status:'failed'}}});
    expect(mocks.pollVideo).not.toHaveBeenCalled();
  });
  it('does not create a standalone audio clip when native video initiation fails', async () => {
    mocks.startVideo.mockResolvedValue({ok:false,code:'provider_error',error:'Falha no motor'});
    const res = await clauthorAdCreativeService.approveAndGenerateVideo('owner-a','project-a',{generateVoiceover:true});
    expect(res.ok).toBe(false);
    expect(mocks.synthesize).not.toHaveBeenCalled();
    expect(res.project?.videoJob).toMatchObject({status:'failed', voiceoverAudioDataUrl:null});
  });
});
