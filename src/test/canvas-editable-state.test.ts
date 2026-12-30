import {beforeEach,describe,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({upload:vi.fn(),download:vi.fn()}));
vi.mock('@/lib/backend/clients.server',()=>({createServiceClient:()=>({storage:{from:()=>mocks}})}));
import {canvasEditableStateSchema} from '@/lib/brand-launch/canvas-editable-state';
import {canvasSnapshotPath,saveCanvasSnapshot,loadCanvasSnapshot} from '@/lib/brand-launch/canvas-editable-state.server';
const state=canvasEditableStateSchema.parse({version:1,ratio:'1:1',background:'data:image/png;base64,aGVsbG8=',backgroundColor:'#112233',layers:[{id:'t1',kind:'text',name:'Título',x:50,y:40,width:60,height:15,rotation:10,opacity:1,text:'Uma marca',fontFamily:'Inter',fontSize:45,color:'#ffffff'},{id:'i1',kind:'image',name:'Logo',x:50,y:80,width:20,height:20,rotation:0,opacity:1,src:'data:image/webp;base64,aGVsbG8='}]});
const target={kind:'artwork' as const,id:'15a4ae07-90d2-4a7c-a2f1-7d8bad9ea1b4'};
beforeEach(()=>{mocks.upload.mockReset().mockResolvedValue({error:null});mocks.download.mockReset().mockResolvedValue({data:{size:500,text:async()=>JSON.stringify(state)},error:null});});
describe('camadas editáveis versionadas',()=>{
  it('restores the same layer geometry, order, colors, fonts and images in immutable private records',async()=>{
    await expect(saveCanvasSnapshot('alice','project-a',target,state)).resolves.toBe(true);
    expect(mocks.upload).toHaveBeenCalledWith('alice/brand-canvas/v1/project-a/artwork/'+target.id+'.json',expect.anything(),{contentType:'application/json',upsert:false});
    expect(await loadCanvasSnapshot('alice','project-a',target)).toEqual(state);
    expect(canvasSnapshotPath('bob','project-a',target)).not.toBe(canvasSnapshotPath('alice','project-a',target));
  });
  it('keys mockup revisions to the rendered image and rejects path traversal',()=>{
    const a={kind:'mockup' as const,id:'mockup-a',renderedUrl:'https://example.com/one.png'};
    expect(canvasSnapshotPath('alice','project-a',a)).not.toBe(canvasSnapshotPath('alice','project-a',{...a,renderedUrl:'https://example.com/two.png'}));
    expect(()=>canvasSnapshotPath('alice','project-a',{...target,id:'../bob'})).toThrow();
  });
  it('rejects remote image URLs, invalid opacity and duplicate layer IDs',()=>{
    expect(canvasEditableStateSchema.safeParse({...state,background:'https://example.com/expiring.png'}).success).toBe(false);
    expect(canvasEditableStateSchema.safeParse({...state,layers:[{...state.layers[0],opacity:10}]}).success).toBe(false);
    expect(canvasEditableStateSchema.safeParse({...state,layers:[state.layers[0],state.layers[0]]}).success).toBe(false);
  });
  it('does not confuse a missing legacy snapshot with a network/storage failure',async()=>{
    mocks.download.mockResolvedValueOnce({error:{statusCode:'404',message:'Object not found'}});
    await expect(loadCanvasSnapshot('alice','project-a',target)).resolves.toBeNull();
    mocks.download.mockResolvedValueOnce({error:{statusCode:'500',message:'offline'}});
    await expect(loadCanvasSnapshot('alice','project-a',target)).rejects.toThrow('Não foi possível consultar');
  });
});
