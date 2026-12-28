import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NATIVE_DRAFT_EVENT, parseNativeDraft, useNativeDraftBridge } from '@/lib/mobile/native-draft-bridge';

const host = window as Window & { ReactNativeWebView?: { postMessage: (message: string) => void } };
function dispatch(id: string, text: string) {
  act(() => { window.dispatchEvent(new CustomEvent(NATIVE_DRAFT_EVENT, { detail: { id, text } })); });
}
afterEach(() => { delete host.ReactNativeWebView; });

describe('native draft handoff', () => {
  it('is inert in the ordinary browser', () => {
    const setter = vi.fn();
    renderHook(() => useNativeDraftBridge('', setter, () => true));
    dispatch('one', 'Restaurante árabe');
    expect(setter).not.toHaveBeenCalled();
  });
  it('prefills only once and acknowledges retries', () => {
    const postMessage=vi.fn();
    const setter=vi.fn();
    host.ReactNativeWebView={postMessage};
    renderHook(() => useNativeDraftBridge('',setter,()=>true));
    dispatch('one','Crie uma marca para restaurante árabe');
    dispatch('one','Crie uma marca para restaurante árabe');
    expect(setter).toHaveBeenCalledTimes(1);
    expect(setter).toHaveBeenCalledWith('Crie uma marca para restaurante árabe');
    expect(JSON.parse(postMessage.mock.calls.at(-1)![0])).toMatchObject({id:'one',status:'accepted'});
    expect(postMessage).toHaveBeenCalledTimes(3);
  });
  it('does not overwrite an existing composition', () => {
    const postMessage=vi.fn();
    const setter=vi.fn();
    host.ReactNativeWebView={postMessage};
    renderHook(() => useNativeDraftBridge('Texto já em edição',setter,()=>true));
    dispatch('one','Outro conteúdo');
    expect(setter).not.toHaveBeenCalled();
    expect(JSON.parse(postMessage.mock.calls.at(-1)![0])).toMatchObject({id:'one',status:'occupied'});
  });
  it('waits for an available composer without losing the draft', () => {
    const postMessage=vi.fn();
    const setter=vi.fn();
    host.ReactNativeWebView={postMessage};
    const {rerender}=renderHook(({ready})=>useNativeDraftBridge('',setter,()=>ready),{initialProps:{ready:false}});
    dispatch('one','Criar um site');
    expect(setter).not.toHaveBeenCalled();
    expect(JSON.parse(postMessage.mock.calls.at(-1)![0])).toMatchObject({status:'unavailable'});
    rerender({ready:true});
    dispatch('one','Criar um site');
    expect(setter).toHaveBeenCalledOnce();
  });
  it('rejects malformed, oversized or empty drafts', () => {
    expect(parseNativeDraft({id:'<bad>',text:'abc'})).toBeNull();
    expect(parseNativeDraft({id:'good',text:'a'.repeat(2001)})).toBeNull();
    expect(parseNativeDraft({id:'good',text:'  '})).toBeNull();
  });
});
