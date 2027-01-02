import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ upload: vi.fn(), list: vi.fn(), download: vi.fn(), storage: vi.fn(), middleware: vi.fn(), project: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const builder = { middleware: (value: unknown) => { mocks.middleware(value); return builder; }, inputValidator: () => builder, handler: (handler: unknown) => handler };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: 'auth-required' }));
vi.mock('@/lib/backend/clients.server', () => ({ createServiceClient: () => ({ storage: { from: mocks.storage } }) }));
vi.mock('@/lib/brand-launch/supabase-repository.server', () => ({getServerBrandRepository:()=>({getProject:mocks.project})}));
import { readBrandHistoryMemory } from '@/lib/chat/brand-history-memory.server';
import { archiveObjectName } from '@/lib/chat/brand-history-memory';
import { saveCloudConversationArchive, listCloudConversationArchive } from '@/lib/chat/cloud-conversation-archive.functions';
const entry = { id: 'b06828ba-f865-4532-bcf2-48866c288eff', endedAt: '2026-12-30T11:00:00.000Z', messages: [{ id:'m1', role:'user' as const, text:'Minha empresa' }] };
const name = Date.parse(entry.endedAt) + '-' + entry.id + '.json';
const save = saveCloudConversationArchive as unknown as (args: {data:{owner:string;entry:typeof entry};context:{userId:string}}) => Promise<{ok:boolean}>;
const list = listCloudConversationArchive as unknown as (args:{data:{owner:string};context:{userId:string}}) => Promise<{entries:Array<typeof entry>}>;
beforeEach(() => {
  for (const fn of [mocks.upload,mocks.list,mocks.download,mocks.storage]) fn.mockClear();
  mocks.storage.mockReturnValue({upload:mocks.upload,list:mocks.list,download:mocks.download});
  mocks.upload.mockResolvedValue({error:null});
  mocks.project.mockResolvedValue({userId:'alice'});
  mocks.list.mockResolvedValue({error:null,data:[{name}]});
  mocks.download.mockResolvedValue({error:null,data:{size:500,text:async()=>JSON.stringify(entry)}});
});
describe('private cloud chat history', () => {
  it('requires authentication and writes immutable revisions in the owner folder', async () => {
    expect(mocks.middleware).toHaveBeenCalledWith(['auth-required']);
    await expect(save({data:{owner:'alice',entry},context:{userId:'alice'}})).resolves.toEqual({ok:true});
    expect(mocks.upload).toHaveBeenCalledWith('alice/chat-archive/v1/'+name, expect.anything(), {contentType:'application/json',upsert:false});
  });
  it('rejects mismatched account before accessing storage', async () => {
    await expect(save({data:{owner:'alice',entry},context:{userId:'bob'}})).rejects.toThrow('conta mudou');
    await expect(list({data:{owner:'alice'},context:{userId:'bob'}})).rejects.toThrow('conta mudou');
    expect(mocks.storage).not.toHaveBeenCalled();
  });
  it('returns the owner revision and treats a storage failure as a failure, not an empty history', async () => {
    await expect(list({data:{owner:'alice'},context:{userId:'alice'}})).resolves.toEqual({entries:[entry]});
    expect(mocks.download).toHaveBeenCalledWith('alice/chat-archive/v1/'+name);
    mocks.list.mockResolvedValueOnce({error:{message:'offline'}});
    await expect(list({data:{owner:'alice'},context:{userId:'alice'}})).rejects.toThrow('Não foi possível');
  });
  it('rejects a foreign brand before storing scoped history and retrieves only same-brand objects', async () => {
    const scoped={...entry,brandProjectId:'cafe',messages:[{id:'m1',role:'user' as const,text:'Café artesanal com entrega expressa'}]};
    const scopedName=archiveObjectName(scoped);
    mocks.project.mockResolvedValueOnce({userId:'bob'});
    await expect(save({data:{owner:'alice',entry:scoped},context:{userId:'alice'}})).rejects.toThrow('Marca não disponível');
    expect(mocks.upload).not.toHaveBeenCalled();
    await expect(save({data:{owner:'alice',entry:scoped},context:{userId:'alice'}})).resolves.toEqual({ok:true});
    expect(mocks.upload).toHaveBeenCalledWith('alice/chat-archive/v1/'+scopedName,expect.anything(),expect.anything());
    const other={...scoped,id:'6a942336-5c9b-4bb4-95e8-4bbcfdc5bf87',brandProjectId:'outro'};
    mocks.list.mockResolvedValueOnce({error:null,data:[{name:scopedName},{name:archiveObjectName(other)},{name:archiveObjectName({...entry,id:'740dba0a-ad07-489c-8edd-d7b9f48244c8'})}]});
    mocks.download.mockResolvedValueOnce({error:null,data:{size:300,text:async()=>JSON.stringify(scoped)}});
    expect(await readBrandHistoryMemory('alice','cafe','entrega expressa')).toContain('Café artesanal');
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(mocks.download).toHaveBeenCalledWith('alice/chat-archive/v1/'+scopedName);
  });
  it('checks ownership of mixed archives and retrieves only matching message tags', async () => {
    const mixed = {...entry, messages: [
      {id:'a',role:'user' as const,text:'Entrega expressa do café',brandProjectId:'cafe'},
      {id:'b',role:'user' as const,text:'Entrega expressa de outra marca',brandProjectId:'outro'},
    ]};
    mocks.project.mockResolvedValueOnce({userId:'alice'}).mockResolvedValueOnce({userId:'bob'});
    await expect(save({data:{owner:'alice',entry:mixed},context:{userId:'alice'}})).rejects.toThrow('Marca não disponível');
    expect(mocks.upload).not.toHaveBeenCalled();
    mocks.project.mockResolvedValue({userId:'alice'});
    await expect(save({data:{owner:'alice',entry:mixed},context:{userId:'alice'}})).resolves.toEqual({ok:true});
    const mixedName = archiveObjectName(mixed);
    expect(mixedName).toContain('--mixed.json');
    mocks.list.mockResolvedValueOnce({error:null,data:[{name:mixedName},{name:name}]});
    mocks.download.mockResolvedValueOnce({error:null,data:{size:300,text:async()=>JSON.stringify(mixed)}});
    const result = await readBrandHistoryMemory('alice','cafe','entrega expressa');
    expect(result).toContain('do café');
    expect(result).not.toContain('outra marca');
    expect(mocks.download).toHaveBeenCalledTimes(1);
  });
  it('accepts a retry of an already stored immutable revision', async () => {
    mocks.upload.mockResolvedValueOnce({error:{statusCode:'409',message:'already exists'}});
    await expect(save({data:{owner:'alice',entry},context:{userId:'alice'}})).resolves.toEqual({ok:true});
  });
});
