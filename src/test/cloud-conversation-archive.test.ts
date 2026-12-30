import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ upload: vi.fn(), list: vi.fn(), download: vi.fn(), storage: vi.fn(), middleware: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const builder = { middleware: (value: unknown) => { mocks.middleware(value); return builder; }, inputValidator: () => builder, handler: (handler: unknown) => handler };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: 'auth-required' }));
vi.mock('@/lib/backend/clients.server', () => ({ createServiceClient: () => ({ storage: { from: mocks.storage } }) }));
import { saveCloudConversationArchive, listCloudConversationArchive } from '@/lib/chat/cloud-conversation-archive.functions';
const entry = { id: 'b06828ba-f865-4532-bcf2-48866c288eff', endedAt: '2026-12-30T11:00:00.000Z', messages: [{ id:'m1', role:'user', text:'Minha empresa' }] };
const name = Date.parse(entry.endedAt) + '-' + entry.id + '.json';
const save = saveCloudConversationArchive as unknown as (args: {data:{owner:string;entry:typeof entry};context:{userId:string}}) => Promise<{ok:boolean}>;
const list = listCloudConversationArchive as unknown as (args:{data:{owner:string};context:{userId:string}}) => Promise<{entries:Array<typeof entry>}>;
beforeEach(() => {
  for (const fn of [mocks.upload,mocks.list,mocks.download,mocks.storage]) fn.mockClear();
  mocks.storage.mockReturnValue({upload:mocks.upload,list:mocks.list,download:mocks.download});
  mocks.upload.mockResolvedValue({error:null});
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
  it('accepts a retry of an already stored immutable revision', async () => {
    mocks.upload.mockResolvedValueOnce({error:{statusCode:'409',message:'already exists'}});
    await expect(save({data:{owner:'alice',entry},context:{userId:'alice'}})).resolves.toEqual({ok:true});
  });
});
