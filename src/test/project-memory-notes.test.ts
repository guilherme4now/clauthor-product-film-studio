import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({read:vi.fn(),write:vi.fn(),ai:vi.fn(),embed:vi.fn(),project:vi.fn(),audit:vi.fn()}));
vi.mock('@/lib/ai/providers.server',()=>({
 storageProvider:{readJson:mocks.read,writeJson:mocks.write},
 textAIProvider:{generateJson:mocks.ai},embeddingProvider:{embedTexts:mocks.embed},
 speechProvider:{},visionAIProvider:{},
}));
vi.mock('@/lib/backend/clients.server',()=>({createServiceClient:()=>({from:()=>({insert:mocks.audit})})}));
vi.mock('@/lib/brand-launch/supabase-repository.server',()=>({getServerBrandRepository:()=>({getProject:mocks.project})}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const builder={middleware:()=>builder,inputValidator:()=>builder,handler:(h:unknown)=>h};return builder;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:'auth'}));
import { rememberProjectNote } from '@/lib/chat/project-memory.functions';
import { readProjectNoteContext } from '@/lib/chat/project-note-context.server';
import { clauthorKnowledgeService } from '@/lib/knowledge/knowledge-service.server';
import { EMPTY_KNOWLEDGE_STORE, type KnowledgeStore } from '@/lib/knowledge/types';
import { parseProjectMemoryCommand, isSafeProjectMemoryNote } from '@/lib/chat/project-chat-memory';

const remember=rememberProjectNote as unknown as (args:{data:{owner:string;projectId:string;note:string};context:{userId:string}})=>Promise<{ok:boolean;id:string}>;
let store:KnowledgeStore;
beforeEach(()=>{
 vi.clearAllMocks();
 store=structuredClone(EMPTY_KNOWLEDGE_STORE);
 mocks.read.mockImplementation(async()=>structuredClone(store));
 mocks.write.mockImplementation(async(_path,next)=>{store=structuredClone(next);});
 mocks.project.mockImplementation(async(user,project)=>({id:project,userId:user}));
 mocks.audit.mockResolvedValue({});
});
const save=(projectId:string,note:string)=>remember({data:{owner:'alice',projectId,note},context:{userId:'alice'}});
describe('explicit business memory',()=>{
 it('recognizes only explicit instructions and prevents credential capture',()=>{
   expect(parseProjectMemoryCommand('Lembre que vendemos café orgânico')).toBe('vendemos café orgânico');
   expect(parseProjectMemoryCommand('Guarde na memória: decoração minimalista')).toBe('decoração minimalista');
   expect(parseProjectMemoryCommand('O que você lembra?')).toBeNull();
   expect(isSafeProjectMemoryNote('senha = segredo')).toBe(false);
   expect(isSafeProjectMemoryNote('CPF 123.456.789-00')).toBe(false);
 });
 it('saves one editable project-scoped library document without AI or duplicate writes',async()=>{
   const first=await save('cafe','Trabalhamos com café orgânico.');
   expect(await save('cafe','Trabalhamos com café orgânico.')).toEqual(first);
   expect(store.documents).toHaveLength(1);
   expect(store.documents[0]).toMatchObject({userId:'alice',projectId:'cafe',permissions:{visibility:'project',projectId:'cafe'},status:'processado'});
   expect(mocks.ai).not.toHaveBeenCalled();
   expect(mocks.embed).not.toHaveBeenCalled();
   expect(mocks.write).toHaveBeenCalledTimes(1);
 });
 it('returns notes for only the authorized company, and removes deleted or archived references',async()=>{
   await save('cafe','Café orgânico e artesanal.');
   await save('auto','Pneus para caminhões.');
   expect(await readProjectNoteContext('alice','cafe')).toContain('Café orgânico');
   expect(await readProjectNoteContext('alice','cafe')).not.toContain('Pneus');
   const query=await clauthorKnowledgeService.queryKnowledge('alice',{query:'escreva um site',projectId:'cafe',strictScope:true,recordUsage:false,useEmbeddings:false,includeProjectMemory:true});
   expect(query.projectMemoryNotes).toHaveLength(1);
   store.documents[0].status='arquivado';
   expect(await readProjectNoteContext('alice','auto')).toBe('');
   mocks.project.mockResolvedValueOnce({userId:'bob'});
   expect(await readProjectNoteContext('alice','cafe')).toBe('');
 });
 it('rejects cross-account and cross-project memory writes',async()=>{
   await expect(remember({data:{owner:'bob',projectId:'cafe',note:'Não misturar'},context:{userId:'alice'}})).rejects.toThrow('conta mudou');
   mocks.project.mockResolvedValueOnce({userId:'bob'});
   await expect(save('cafe','Não misturar')).rejects.toThrow('Marca não disponível');
   expect(mocks.write).not.toHaveBeenCalled();
 });
});
