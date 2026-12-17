import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { EMPTY_SOCIAL_LINKS, normalizeSocialLinks } from './social-links';

const PATH = 'system/site/social-links.json';
const schema = z.object({
  instagram: z.string().max(500), linkedin: z.string().max(500),
  youtube: z.string().max(500), facebook: z.string().max(500), tiktok: z.string().max(500),
});
async function assertAdmin(userId: string) {
  const { data, error } = await createServiceClient().from('user_roles')
    .select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle();
  if (error || !data) throw new Error('Acesso restrito a administradores.');
}
async function readLinks() {
  const { data, error } = await createServiceClient().storage.from('squad-attachments').download(PATH);
  if (error) {
    const code = String((error as { statusCode?: string | number; status?: number }).statusCode ?? (error as { status?: number }).status ?? '');
    if (code === '404' || /^object not found$/i.test(error.message)) return { ...EMPTY_SOCIAL_LINKS };
    throw new Error('Não foi possível carregar os links sociais.');
  }
  if (!data) throw new Error('Não foi possível carregar os links sociais.');
  return normalizeSocialLinks(schema.parse(JSON.parse(await data.text())));
}
export const getPublicSocialLinks = createServerFn({ method: 'GET' }).handler(async () => {
  try { return await readLinks(); } catch { return { ...EMPTY_SOCIAL_LINKS }; }
});
export const getAdminSocialLinks = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => { await assertAdmin(context.userId); return readLinks(); });
export const saveAdminSocialLinks = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => schema.parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const links = normalizeSocialLinks(data);
    const { error } = await createServiceClient().storage.from('squad-attachments').upload(
      PATH, new TextEncoder().encode(JSON.stringify(links)), { contentType: 'application/json', upsert: true },
    );
    if (error) throw new Error('Não foi possível salvar os links sociais.');
    return links;
  });
