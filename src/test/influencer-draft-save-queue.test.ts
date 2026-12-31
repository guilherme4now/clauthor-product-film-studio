import { describe, expect, it, vi } from 'vitest';
import { createInfluencerDraftSaveQueue } from '@/lib/influencer-draft-save-queue';
import type { InfluencerDraft } from '@/lib/influencer-draft';
const draft = (name: string) => ({id:null,currentStep:1,product:{name},influencer:{},productImagePath:null,referenceImagePath:null} as InfluencerDraft);
describe('UGC autosave write queue',()=>{
  it('serializes concurrent saves and reuses the allocated draft id',async()=>{
    let release!:()=>void;
    const wait=new Promise<void>(resolve=>{release=resolve;});
    const save=vi.fn(async (d:InfluencerDraft)=>{await wait;return {...d,id:'one'};});
    const queue=createInfluencerDraftSaveQueue(save);
    const first=queue.enqueue(draft('A')),second=queue.enqueue(draft('B'));
    await Promise.resolve();
    expect(save).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([first,second]);
    expect(save.mock.calls.map(([d])=>[d.id,d.product.name])).toEqual([[null,'A'],['one','B']]);
    expect(queue.lastSaved).toBe(queue.signature(draft('B')));
  });
  it('allows retry after failure without skipping a subsequent write',async()=>{
    const save=vi.fn(async (d:InfluencerDraft)=>({...d,id:'one'})).mockRejectedValueOnce(new Error('offline'));
    const queue=createInfluencerDraftSaveQueue(save);
    await expect(queue.enqueue(draft('A'))).rejects.toThrow('offline');
    await expect(queue.enqueue(draft('B'))).resolves.toMatchObject({id:'one'});
  });
});
