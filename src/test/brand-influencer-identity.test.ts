import { describe, expect, it, vi, beforeEach } from 'vitest';
import { emptyDraft } from '@/lib/influencer-draft';
import { applyOfficialInfluencer, brandIdentityPlanFields, brandInfluencerIdentitySchema, isAllowedInfluencerReferenceSource, isIdentityReferenceForUser, isOfficialInfluencerReference, matchesOfficialInfluencer, newBrandInfluencerCampaign, prefillNewCampaignProduct, validateOfficialInfluencer } from '@/lib/branding/brand-influencer-identity';
import { buildInfluencerVideoPrompt } from '@/lib/influencer-photorealism-prompt';

const context = {projectId:'project-a',brandName:'Aurora',audience:'adultos',tone:'premium',visualDirection:'editorial',palette:['#ffffff']};
const revision='d400900a-ef03-4ad7-9d37-29a2fba96e3b';
const profile = {...emptyDraft(context).influencer, gender:'woman' as const,name:'Luna',age:'27',personality:'Espontânea',languageAccent:'Português brasileiro mineiro',speechStyle:'Ritmo natural e caloroso',realPersonAuthorized:true as const,aiNoticeAccepted:true as const};
const identity = brandInfluencerIdentitySchema.parse({projectId:context.projectId,revision,profile,savedAt:'2026-12-27T00:00:00.000Z',referencePath:`owner/influencer-brand/project-a/${revision}.jpg`});

describe('Identidade oficial da influencer',()=>{
  it('requires adult identity, photo, explicit consent, personality and voice direction',()=>{
    expect(validateOfficialInfluencer(emptyDraft(context).influencer,null).length).toBeGreaterThan(3);
    expect(validateOfficialInfluencer({...profile,age:'17'},identity.referencePath).length).toBeGreaterThan(0);
    expect(validateOfficialInfluencer(profile,identity.referencePath)).toEqual([]);
    expect(validateOfficialInfluencer({...profile,realPersonAuthorized:false},identity.referencePath)).not.toEqual([]);
  });
  it('opens a completely new campaign with the same reference, not the previous product',()=>{
    const original = {...applyOfficialInfluencer(emptyDraft(context),identity), id:'old-draft',productImagePath:'owner/influencer/product-old.jpg',product:{...emptyDraft(context).product,name:'Produto velho',price:'99',confirmed:true}};
    const next = newBrandInfluencerCampaign(context,identity);
    expect(next).toMatchObject({id:null, currentStep:1,product:{name:'',price:'',confirmed:false,targetAudience:'adultos'},productImagePath:null,referenceImagePath:identity.referencePath,influencer:profile});
    expect(original.product.name).toBe('Produto velho');
    expect(matchesOfficialInfluencer(next,identity)).toBe(true);
    expect(matchesOfficialInfluencer({...next,influencer:{...profile,speechStyle:'outra voz'}},identity)).toBe(false);
    expect(()=>applyOfficialInfluencer(emptyDraft({...context,projectId:'other'}),identity)).toThrow();
  });
  it('prefills only a new campaign with the current project photo, without changing an existing draft or confirming the product', () => {
    const path = `owner/brand-media/project-a/product/${revision}.png`;
    const media = {product:{id:revision,title:'Produto',storagePath:path,createdAt:'2026-01-01',previewUrl:null}};
    const next = newBrandInfluencerCampaign(context,identity);
    expect(prefillNewCampaignProduct(next,media)).toMatchObject({productImagePath:path, product:{confirmed:false,name:''}});
    const prior = {...next,id:'existing',productImagePath:'owner/influencer/product-old.jpg'};
    expect(prefillNewCampaignProduct(prior,media)).toBe(prior);
    expect(prefillNewCampaignProduct({...next,brandProjectId:'project-b'},media).productImagePath).toBeNull();
    expect(prefillNewCampaignProduct({...next,productImagePath:'custom.jpg'},media).productImagePath).toBe('custom.jpg');
  });
  it('enforces photo path ownership and exact project, with no traversal or mutation of old official versions',()=>{
    expect(isAllowedInfluencerReferenceSource('owner','project-a','owner/influencer/reference-123.jpg')).toBe(true);
    expect(isAllowedInfluencerReferenceSource('owner','project-a',identity.referencePath)).toBe(true);
    expect(isAllowedInfluencerReferenceSource('other','project-a',identity.referencePath)).toBe(false);
    expect(isAllowedInfluencerReferenceSource('owner','project-b',identity.referencePath)).toBe(false);
    expect(isAllowedInfluencerReferenceSource('owner','project-a','owner/influencer/reference-../x.jpg')).toBe(false);
    expect(isOfficialInfluencerReference(identity.referencePath)).toBe(true);
    expect(isIdentityReferenceForUser('owner',identity)).toBe(true);
    expect(isIdentityReferenceForUser('other',identity)).toBe(false);
  });
  it('derives the planner persona and the voice direction from the saved identity',()=>{
    const creator = brandIdentityPlanFields(profile);
    expect(creator.nome).toBe('Luna');
    expect(creator.estiloComunicacao).toContain('mineiro');
    const prompt=buildInfluencerVideoPrompt({plan:{criadora:creator,roteiro:{cenas:[]}},brief:{format:'vertical'},durationSeconds:8,hasInfluencerReference:true,officialSpeechStyle:creator.estiloComunicacao});
    expect(prompt).toContain('OFFICIAL PRESENTER VOICE DIRECTION');
    expect(prompt).toContain('mineiro');
    expect(prompt).toContain('Ritmo natural e caloroso');
  });
});

const mocks = vi.hoisted(()=>({generate:vi.fn()}));
vi.mock('@lovable.dev/ai-gateway',async()=>({...await vi.importActual<typeof import('@lovable.dev/ai-gateway')>('@lovable.dev/ai-gateway'),generateVideo:mocks.generate}));
import { submitOmniFirstVideo } from '@/lib/ai/omni-video.server';
import { RequestRejectedError } from '@lovable.dev/ai-gateway';

describe('Vídeo da influencer oficial',()=>{
  beforeEach(()=>mocks.generate.mockReset());
  const params = {prompt:'Vídeo do produto',aspectRatio:'9:16' as const,durationSeconds:8,imageBase64:'PRODUCT',imageMimeType:'image/png',characterReference:{bytesBase64Encoded:'FACE',mimeType:'image/jpeg'}};
  it('sends both images in the correct order to Omni',async()=>{
    mocks.generate.mockResolvedValue({id:'job-1'});
    const result=await submitOmniFirstVideo(params);
    expect(result.jobId).toBe('job-1');
    expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({input:expect.arrayContaining([
      {type:'image',data:'PRODUCT',mime_type:'image/png'},{type:'image',data:'FACE',mime_type:'image/jpeg'},
    ]),response_format:expect.objectContaining({duration:'8s'})}));
  });
  it('keeps the director instruction in input instead of unsupported system_instruction',async()=>{
    mocks.generate.mockResolvedValue({id:'job-1'});
    await submitOmniFirstVideo({...params,systemInstruction:'Preserve product label'});
    const sent=mocks.generate.mock.calls[0][0];
    expect(sent).not.toHaveProperty('system_instruction');
    expect(sent.input).toEqual(expect.arrayContaining([expect.objectContaining({type:'text',text:expect.stringContaining('Preserve product label')})]));
  });
  it('falls back only to an eight-second request that still carries both asset references',async()=>{
    mocks.generate.mockRejectedValueOnce(new RequestRejectedError('invalid Omni parameters',{httpStatus:400}))
      .mockRejectedValueOnce(new RequestRejectedError('invalid Omni parameters',{httpStatus:400}))
      .mockResolvedValueOnce({id:'veo-job'});
    expect((await submitOmniFirstVideo(params)).jobId).toBe('veo-job');
    expect(mocks.generate).toHaveBeenCalledTimes(3);
    expect(mocks.generate.mock.calls[2]?.[0]).toMatchObject({model:'google/veo-3.1-fast',
      instances:[{referenceImages:[
        {image:{bytesBase64Encoded:'PRODUCT'},referenceType:'asset'},
        {image:{bytesBase64Encoded:'FACE'},referenceType:'asset'},
      ]}], parameters:{durationSeconds:8,aspectRatio:'9:16'}});
  });
  it('never retries an ambiguous submission or drops either reference',async()=>{
    mocks.generate.mockResolvedValue({});
    const error = await submitOmniFirstVideo(params).then(()=>null, err=>err);
    expect(error?.message).toContain('identificador');
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    const invalid = await submitOmniFirstVideo({...params,durationSeconds:6}).then(()=>null, err=>err);
    expect(invalid?.message).toContain('8 segundos');
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
});

describe('Paid eight-second influencer video', () => {
  beforeEach(() => mocks.generate.mockReset());
  const config = { prompt: 'Commercial', aspectRatio: '9:16' as const, durationSeconds: 8, imageBase64: 'PRODUCT', exactDuration: true, preferHighRes: false };
  it('falls back after a definite rejection without changing the approved duration', async () => {
    mocks.generate.mockRejectedValueOnce(new RequestRejectedError('invalid parameters', {httpStatus:400})).mockResolvedValueOnce({id:'veo'});
    expect(await submitOmniFirstVideo(config)).toMatchObject({jobId:'veo'});
    expect(mocks.generate).toHaveBeenCalledTimes(2);
    expect(mocks.generate.mock.calls[1]?.[0]).toMatchObject({parameters:{durationSeconds:8,resolution:'720p'}});
  });
  it('does not submit a second job when the first request is uncertain', async () => {
    mocks.generate.mockRejectedValueOnce(new Error('connection lost'));
    await expect(submitOmniFirstVideo(config)).rejects.toThrow('connection lost');
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
  it('recovers a job id supplied by the gateway instead of generating another clip', async () => {
    mocks.generate.mockRejectedValueOnce(new RequestRejectedError('check status', {ids:{jobId:'accepted-job'}}));
    expect(await submitOmniFirstVideo(config)).toMatchObject({jobId:'accepted-job'});
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
});

describe('Native commercial render',()=>{
  beforeEach(()=>mocks.generate.mockReset());
  const params={prompt:'Professional commercial',aspectRatio:'9:16' as const,durationSeconds:8,imageBase64:'PRODUCT',imageMimeType:'image/png',exactDuration:true,preferVeo:true};
  it('starts the native Veo model with eight seconds, the product photo and native sound; fallback keeps all of them',async()=>{
    mocks.generate.mockRejectedValueOnce(new RequestRejectedError('resolution unavailable',{httpStatus:400})).mockResolvedValueOnce({id:'veo-8s'});
    expect(await submitOmniFirstVideo(params)).toMatchObject({jobId:'veo-8s',model:'google/veo-3.1-fast',resolution:'720p'});
    expect(mocks.generate).toHaveBeenCalledTimes(2);
    for(const [call] of mocks.generate.mock.calls){
      expect(call).not.toHaveProperty('system_instruction');
      expect(call).toMatchObject({model:'google/veo-3.1-fast',instances:[{image:{bytesBase64Encoded:'PRODUCT',mimeType:'image/png'}}],parameters:{durationSeconds:8,generateAudio:true,aspectRatio:'9:16'}});
    }
  });
  it('does not retry a native request with unknown outcome or an accepted job',async()=>{
    mocks.generate.mockRejectedValueOnce(new Error('connection lost'));
    await expect(submitOmniFirstVideo(params)).rejects.toThrow('connection lost');
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    mocks.generate.mockReset();
    mocks.generate.mockRejectedValueOnce(new RequestRejectedError('accepted',{ids:{jobId:'existing'}}));
    expect(await submitOmniFirstVideo(params)).toMatchObject({jobId:'existing'});
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
});
