import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { MODULES, defaultModuleVisibility, type ModuleId, type ModuleVisibility } from './module-visibility';

async function readFlags(): Promise<ModuleVisibility & { configured: boolean }> {
  const { data, error } = await createServiceClient().from('workspace_module_visibility').select('module_id, is_visible');
  // The UI can deploy before the additive migration without interrupting existing customer journeys.
  // Only a missing table is treated as not configured; other DB errors still surface.
  if (error?.code === '42P01' || error?.code === 'PGRST205') return { ...defaultModuleVisibility(true), configured: false };
  if (error) throw new Error('Não foi possível carregar a visibilidade dos módulos.');
  const flags = defaultModuleVisibility(true);
  for (const row of data ?? []) {
    if (MODULES.some((module) => module.id === row.module_id)) flags[row.module_id as ModuleId] = row.is_visible === true;
  }
  return { ...flags, configured: true };
}

export const getModuleVisibility = createServerFn({ method: 'GET' })
  .handler(async () => readFlags());

export const setModuleVisibility = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    moduleId: z.enum(['influencer','propostas','brand-launch','reels','ad-video','creatives','crm-erp','studio']),
    visible: z.boolean(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = createServiceClient();
    const { data: role, error: roleError } = await db.from('user_roles').select('role')
      .eq('user_id', context.userId).eq('role', 'admin').maybeSingle();
    if (roleError || !role) throw new Error('Acesso restrito a administradores.');
    const { error } = await db.from('workspace_module_visibility').upsert({
      module_id: data.moduleId, is_visible: data.visible, updated_at: new Date().toISOString(), updated_by: context.userId,
    }, { onConflict: 'module_id' });
    if (error) throw new Error('Não foi possível salvar a visibilidade.');
    return { ok: true as const, moduleId: data.moduleId, visible: data.visible };
  });
