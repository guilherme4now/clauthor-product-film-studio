import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { COMPOSIO_APPS } from './composio';
import { beginComposio, cancelComposio, disconnectComposio, finishComposio, listComposioStatus, previewComposio } from './composio.server';

const appInput = z.object({ app: z.enum(COMPOSIO_APPS) }).strict();
export const listComposioFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(({ context }) => listComposioStatus(context.userId));
export const beginComposioFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((data: unknown) => appInput.parse(data)).handler(({ context, data }) => beginComposio(context.userId, data.app));
export const finishComposioFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((data: unknown) => z.object({ sessionUri: z.string().min(1).max(4096) }).strict().parse(data)).handler(({ context, data }) => finishComposio(context.userId, data.sessionUri));
export const cancelComposioFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(({ context }) => cancelComposio(context.userId));
export const previewComposioFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((data: unknown) => appInput.parse(data)).handler(({ context, data }) => previewComposio(context.userId, data.app));
export const disconnectComposioFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((data: unknown) => appInput.parse(data)).handler(({ context, data }) => disconnectComposio(context.userId, data.app));
