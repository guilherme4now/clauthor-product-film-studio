import { useSyncExternalStore } from "react";

/** Contextual one-click actions shown inside the chat composer, next to "Enviar". */
export type ComposerAction = {
  id: string;
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
};

let actions: ComposerAction[] = [];
const listeners = new Set<() => void>();

export function setComposerActions(next: ComposerAction[]) {
  actions = next;
  listeners.forEach((l) => l());
}

export function useComposerActions() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => actions,
    () => actions,
  );
}
