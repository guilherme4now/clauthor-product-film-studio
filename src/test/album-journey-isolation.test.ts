import { describe, expect, it } from 'vitest';
import { canAutoResumeAlbumPayment, matchesAlbumPayment, validAlbumCheckoutId } from '@/lib/billing/album-checkout-identity';
import { getStudioCampaign, resolveCampaignAlbum } from '@/lib/studio/studio-campaigns';
import { suggestChatActions } from '@/lib/chat/chat-action-suggestions';
import type { StudioAlbum, StudioAlbumScene } from '@/lib/studio/albums-catalog';
const scene = (id: string, subjectType: StudioAlbumScene['subjectType'], categories: string[] = [], petSpecies?: StudioAlbumScene['petSpecies']): StudioAlbumScene => ({id,title:id,alt:id,src:'/images/'+id+'.jpg',swapPrompt:'',subjectType,categories,petSpecies});
const album = (id: string, scenes: StudioAlbumScene[], isPublished = true): StudioAlbum => ({id,slug:id,title:id,subtitle:'',theme:'Estúdio',subjectType:scenes[0].subjectType,scenes,coverSrc:scenes[0].src,isPublished,showInEstudio:true,showInChat:true,updatedAt:''});
const pet = album('album-pets',[scene('dog','pet',[],'dog'),scene('cat','pet',[],'cat'),scene('both','pet',[],'both'),scene('natal-pet','pet',['Natal']),scene('product','produto')]);
const produto = album('produto',[scene('p','produto')]);
const natal = album('album-natal-produtos',[scene('natal-product','produto')]);
const baby = album('bebe',[scene('baby','bebe')]);
describe('album journey isolation',()=>{
  it('locks campaigns to real scenes and separates Christmas',()=>{
    expect(resolveCampaignAlbum([pet,produto,natal,baby],getStudioCampaign('cachorro')!)?.scenes.map(s=>s.id)).toEqual(['dog','both']);
    expect(resolveCampaignAlbum([pet,produto,natal,baby],getStudioCampaign('pet')!,'christmas')?.scenes.map(s=>s.id)).toEqual(['natal-pet']);
    expect(resolveCampaignAlbum([natal],getStudioCampaign('produto')!)).toBeNull();
    expect(resolveCampaignAlbum([produto,baby],getStudioCampaign('pet')!)).toBeNull();
    expect(resolveCampaignAlbum([{...pet,isPublished:false}],getStudioCampaign('pet')!)).toBeNull();
    expect(resolveCampaignAlbum([pet,produto,baby],getStudioCampaign('bebe')!)?.id).toBe('bebe');
  });
  it('rejects unknown and wrong-album payments and unrelated user approvals',()=>{
    const requested={albumId:'album-pets',userId:'cliente'};
    const payment={status:'approved',transaction_amount:59,metadata:{user_id:'cliente',album_id:'album-pets',offer_id:'album'}};
    expect(matchesAlbumPayment(requested,payment)).toBe(true);
    expect(matchesAlbumPayment({...requested,albumId:'produto'},payment)).toBe(false);
    expect(matchesAlbumPayment({...requested,userId:'outro'},payment)).toBe(false);
    expect(matchesAlbumPayment(requested,{status:'approved',transaction_amount:59})).toBe(false);
    expect(matchesAlbumPayment(requested,{...payment,transaction_amount:0})).toBe(false);
    expect(validAlbumCheckoutId('')).toBe(false);
  });
  it('stress: payment cannot auto-resume another session or album',()=>{
    for(let i=0;i<100;i++){
      const current={albumId:i%2?'album-pets':'produto',sessionId:'s'+i,title:'Album'};
      expect(canAutoResumeAlbumPayment({albumId:current.albumId,sessionId:current.sessionId,paymentId:'p'+i},current)).toBe(true);
      expect(canAutoResumeAlbumPayment({albumId:i%2?'produto':'album-pets',sessionId:current.sessionId,paymentId:'p'+i},current)).toBe(false);
      expect(canAutoResumeAlbumPayment({albumId:current.albumId,sessionId:'old',paymentId:'p'+i},current)).toBe(false);
    }
  });
  it('chat recommends the requested destination only',()=>{
    expect(suggestChatActions('Quero um álbum','O Natal é especial','home').some(a=>a.target==='studio-natal')).toBe(false);
    expect(suggestChatActions('Quero um álbum pet de Natal','','home')[0]?.target).toBe('studio-pets-natal');
    expect(suggestChatActions('Quero criar logo','','home')[0]?.target).toBe('brand-launch');
    expect(suggestChatActions('Quero um álbum Pet','','studio').some(a=>a.target.startsWith('studio'))).toBe(false);
  });
});
