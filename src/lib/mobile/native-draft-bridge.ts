import { useEffect, useRef } from 'react';

export const NATIVE_DRAFT_EVENT = 'clauthor:native-draft:v1';
export const NATIVE_DRAFT_MAX = 2000;
type MobileDraft = { id: string; text: string };
type Result = 'accepted' | 'occupied' | 'unavailable';
type NativeHost = Window & { ReactNativeWebView?: { postMessage: (data: string) => void } };

export function parseNativeDraft(detail: unknown): MobileDraft | null {
  if (!detail || typeof detail !== 'object') return null;
  const { id, text } = detail as Partial<MobileDraft>;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)
      || typeof text !== 'string' || text.length > NATIVE_DRAFT_MAX || text.trim().length < 2) return null;
  return { id, text: text.trim() };
}

/** Prefills the existing controlled chat composer. It never sends a message,
 * starts a run, consumes credits, stores authentication data or changes billing. */
export function useNativeDraftBridge(text: string, setText: (text: string) => void, canAccept: () => boolean) {
  const current = useRef({ text, setText, canAccept });
  current.current = { text, setText, canAccept };
  const accepted = useRef(new Set<string>());

  useEffect(() => {
    const nativeHost = (window as NativeHost).ReactNativeWebView;
    if (!nativeHost || typeof nativeHost.postMessage !== 'function') return;
    const reply = (id: string, status: Result) => {
      try { nativeHost.postMessage(JSON.stringify({ type: 'clauthor:draft-result', version: 1, id, status })); } catch { /* Native screen may have closed. */ }
    };
    const onDraft = (event: Event) => {
      const draft = parseNativeDraft((event as CustomEvent<unknown>).detail);
      if (!draft) return;
      if (accepted.current.has(draft.id)) { reply(draft.id, 'accepted'); return; }
      if (!current.current.canAccept()) { reply(draft.id, 'unavailable'); return; }
      if (current.current.text.trim() && current.current.text.trim() !== draft.text) { reply(draft.id, 'occupied'); return; }
      // Synchronize the ref immediately, before React renders, to resist repeated events.
      current.current = { ...current.current, text: draft.text };
      accepted.current.add(draft.id);
      if (accepted.current.size > 64) {
        const oldest = accepted.current.values().next().value;
        if (oldest) accepted.current.delete(oldest);
      }
      current.current.setText(draft.text);
      reply(draft.id, 'accepted');
    };
    window.addEventListener(NATIVE_DRAFT_EVENT, onDraft);
    try { nativeHost.postMessage(JSON.stringify({ type: 'clauthor:ready', version: 1 })); } catch { /* Normal web is unaffected. */ }
    return () => window.removeEventListener(NATIVE_DRAFT_EVENT, onDraft);
  }, []);
}
