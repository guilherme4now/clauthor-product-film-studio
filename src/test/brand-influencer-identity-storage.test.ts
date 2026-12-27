import { beforeEach, describe, expect, it, vi } from 'vitest';
const store = vi.hoisted(()=>new Map<string,unknown>());
const mocks=vi.hoisted(()=>({getProject:vi.fn(),download:vi.fn(),downloadBinary:vi.fn(),uploadBinary:vi.fn(),writeJson:vi.fn()}));
vi.mock('@/lib/backend/clients.server',()=>({createServiceClient:()=>({storage:{from:()=>({download:mocks.download})}})}));
vi.mock('@/lib/brand-launch/supabase-repository.server',()=>({getServerBrandRepository:()=>({getProject:mocks.getProject})}));
vi.mock('@/lib/ai/providers.server',()=>({storageProvider:{downloadBinary:mocks.downloadBinary,uploadBinary:mocks.uploadBinary,writeJson:mocks.writeJson}}));
import { loadBrandInfluencerIdentity,loadBrandInfluencerVersion,saveBrandInfluencerIdentity } from '@/lib/branding/brand-influencer-identity.server';

const profile = {gender:'woman',name:'Maya',age:'29',eyes:'castanho',hair:'castanho',skinTone:'',appearance:'natural',bodyType:'',clothing:'',personality:'direta',languageAccent:'Português do Brasil',speechStyle:'calma',extraDetails:'',realPersonAuthorized:true,aiNoticeAccepted:true};
beforeEach(()=>{
  vi.clearAllMocks(); store.clear();
  mocks.getProject.mockImplementation(async (user, project)=>user==='owner' && project==='brand-a' ? {id:project,userId:user} : null);
  mocks.download.mockImplementation(async path=>store.has(path)?{data:{text:async()=>JSON.stringify(store.get(path))},error:null}:{data:null,error:{statusCode:'404',message:'Object not found'}});
  mocks.downloadBinary.mockResolvedValue({bytes:new Uint8Array([255,216,255,1,2]),contentType:'image/jpeg'});
  mocks.writeJson.mockImplementation(async(path,value)=>{store.set(path,structuredClone(value));});
  mocks.uploadBinary.mockResolvedValue(undefined);
});
describe('private persistent influencer identity versions',()=>{
  it('saves a copy, retains earlier portrait versions, restores latest, and does not clone again for an unchanged identity',async()=>{
    expect(await loadBrandInfluencerIdentity('owner','brand-a')).toBeNull();
    const first=await saveBrandInfluencerIdentity('owner','brand-a',profile,'owner/influencer/reference-1.jpg');
    expect(first.referencePath).toContain('owner/influencer-brand/brand-a/');
    expect(mocks.uploadBinary).toHaveBeenCalledWith(first.referencePath,expect.any(Uint8Array),'image/jpeg');
    expect(await loadBrandInfluencerIdentity('owner','brand-a')).toEqual(first);
    expect(await saveBrandInfluencerIdentity('owner','brand-a',profile,first.referencePath)).toEqual(first);
    expect(mocks.uploadBinary).toHaveBeenCalledTimes(1);
    const second=await saveBrandInfluencerIdentity('owner','brand-a',{...profile,speechStyle:'ritmo rápido'},first.referencePath);
    expect(second.revision).not.toBe(first.revision);
    expect(await loadBrandInfluencerVersion('owner','brand-a',first.revision)).toEqual(first);
    expect(await loadBrandInfluencerIdentity('owner','brand-a')).toEqual(second);
  });
  it('denies access before reading another project or downloading an unauthorized reference',async()=>{
    await expect(loadBrandInfluencerIdentity('other','brand-a')).rejects.toThrow(/Projeto/);
    await expect(saveBrandInfluencerIdentity('owner','brand-a',profile,'other/influencer/reference-1.jpg')).rejects.toThrow(/imagem/);
    expect(mocks.downloadBinary).not.toHaveBeenCalled();
    expect(mocks.writeJson).not.toHaveBeenCalled();
  });
  it('does not create empty identity on read failures and rejects invalid binary',async()=>{
    mocks.download.mockResolvedValueOnce({data:null,error:{message:'network failed',statusCode:'500'}});
    await expect(loadBrandInfluencerIdentity('owner','brand-a')).rejects.toThrow(/carregar/);
    mocks.downloadBinary.mockResolvedValueOnce({bytes:new Uint8Array([1,2,3]),contentType:'image/webp'});
    await expect(saveBrandInfluencerIdentity('owner','brand-a',profile,'owner/influencer/reference-1.jpg')).rejects.toThrow(/JPG ou PNG/);
    expect(mocks.uploadBinary).not.toHaveBeenCalled();
    expect(mocks.writeJson).not.toHaveBeenCalled();
  });
});
