import { useCallback, useReducer, type SetStateAction } from 'react';
import type { SiteDraft } from './imported-site-editor';

export type SiteDraftHistory={past:SiteDraft[];present:SiteDraft;future:SiteDraft[]};
export type SiteDraftAction={type:'edit';value:SetStateAction<SiteDraft>}|{type:'undo'|'redo'};
export function siteDraftHistoryReducer(state:SiteDraftHistory,action:SiteDraftAction):SiteDraftHistory {
  if(action.type==='undo'){
    const previous=state.past.at(-1);
    return previous?{past:state.past.slice(0,-1),present:previous,future:[state.present,...state.future].slice(0,20)}:state;
  }
  if(action.type==='redo'){
    const next=state.future[0];
    return next?{past:[...state.past,state.present].slice(-20),present:next,future:state.future.slice(1)}:state;
  }
  if(action.type!=='edit')return state;
  const next=typeof action.value==='function'?action.value(state.present):action.value;
  if(next===state.present)return state;
  return {past:[...state.past,state.present].slice(-20),present:next,future:[]};
}
export function useSiteDraftHistory(initial:()=>SiteDraft){
  const [history,dispatch]=useReducer(siteDraftHistoryReducer,undefined,()=>({past:[],present:initial(),future:[]}));
  const setDraft=useCallback((value:SetStateAction<SiteDraft>)=>dispatch({type:'edit',value}),[]);
  return {draft:history.present,setDraft,canUndo:history.past.length>0,canRedo:history.future.length>0,undo:()=>dispatch({type:'undo'}),redo:()=>dispatch({type:'redo'})};
}
