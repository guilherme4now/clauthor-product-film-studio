import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { storageProvider } from '@/lib/ai/providers.server';
import { resolveReferenceAssetsServer } from './reference-library.server';
import { serializeSocialCampaignDraft, socialCampaignDraftSchema } from './social-campaign-draft';

const projectId = z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/);
const pathFor = (user: string, project: string) => `users/${encodeURIComponent(user)}/brand-launch/social/${project}.json`;
async function ownedPath(user: string, project: string) {
  if (!await getServerBrandRepository().getProject(user, project)) throw new Error('Projeto de marca não encontrado.');
  return pathFor(user, project);
}

export const loadSocialCampaignDraftFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ projectId }).parse(input))
  .handler(async ({ data, context }) => {
    const path = await ownedPath(context.userId, data.projectId);
    const result = await createServiceClient().storage.from('squad-attachments').download(path);
    if (result.error) {
      const status = String((result.error as { statusCode?: string | number }).statusCode ?? '');
      if (status === '404' || /object not found/i.test(result.error.message)) return null;
      throw new Error('Não foi possível recuperar a campanha. Tente novamente antes de editar.');
    }
    if (!result.data) throw new Error('Resposta de armazenamento inválida.');
    const draft = socialCampaignDraftSchema.parse(JSON.parse(await result.data.text()));
    const ids = [...new Set([...draft.items.map(i=>i.generatedAssetId), ...Object.values(draft.versionHistory).flatMap(v=>v.map(i=>i.assetId))].filter((id): id is string=>Boolean(id)))];
    const assets = ids.length ? await resolveReferenceAssetsServer({ userId: context.userId, projectId: data.projectId, isAdmin: false }, ids) : [];
    const urls = new Map(await Promise.all(assets.map(async asset => [
      asset.id, asset.storagePath ? await storageProvider.createSignedUrl(asset.storagePath, 3600) : asset.previewUrl,
    ] as const)));
    return {
      ...draft,
      items: draft.items.map(i=>({...i, imageUrl: i.generatedAssetId ? urls.get(i.generatedAssetId) ?? null : i.imageUrl})),
      versionHistory: Object.fromEntries(Object.entries(draft.versionHistory).map(([key, versions]) =>
        [key, versions.map(v=>({...v, imageUrl: v.assetId ? urls.get(v.assetId) ?? null : v.imageUrl}))])),
    };
  });

export const saveSocialCampaignDraftFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ projectId, draft: socialCampaignDraftSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const path = await ownedPath(context.userId, data.projectId);
    const snapshot = serializeSocialCampaignDraft(data.draft);
    if (JSON.stringify(snapshot).length > 1_000_000) throw new Error('Campanha grande demais para salvar.');
    await storageProvider.writeJson(path, snapshot);
    return { saved: true };
  });
