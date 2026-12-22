import { resolveAlbumLaunchChatIntent } from './universal-intent';

/** UI routing only; the server always verifies the confirmed demo identity. */
export function resolveMastraPilotMessage(text: string, selected: boolean, demoHome = false, hasAttachments = false): string | null {
  const trimmed = text.trim();
  if (/^\/agente(?:\s|$)/i.test(trimmed)) return trimmed.replace(/^\/agente\s*/i, '').trim();
  if (selected) return trimmed;
  if (!demoHome || hasAttachments || !trimmed || trimmed.startsWith('/')) return null;
  const intent = resolveAlbumLaunchChatIntent(trimmed);
  // Explicit studio creation and pricing remain in the existing album experience.
  if (intent.kind === 'album' || intent.kind === 'price' || intent.kind === 'studio-edit') return null;
  return trimmed;
}
