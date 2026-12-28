import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { GOOGLE_MCP_IDS } from './google-mcp';
import { beginGoogleMcpOAuth, disconnectGoogleMcp, finishGoogleMcpOAuth, listGoogleMcpStatus, verifyGoogleMcp } from './google-mcp.server';
const appInput = z.object({ app: z.enum(GOOGLE_MCP_IDS) });
export const listGoogleMcpFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(({ context }) => listGoogleMcpStatus(context.userId));
export const beginGoogleMcpFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => appInput.parse(input)).handler(({ context, data }) => beginGoogleMcpOAuth(context.userId, data.app));
export const finishGoogleMcpFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => z.object({ code: z.string().min(1).max(4096), state: z.string().min(1).max(4096) }).parse(input)).handler(({ context, data }) => finishGoogleMcpOAuth(context.userId, data.code, data.state));
export const verifyGoogleMcpFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => appInput.parse(input)).handler(({ context, data }) => verifyGoogleMcp(context.userId, data.app));
export const disconnectGoogleMcpFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => appInput.parse(input)).handler(({ context, data }) => disconnectGoogleMcp(context.userId, data.app));

export const previewGoogleMcpFn = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((input: unknown) => appInput.parse(input)).handler(({ context, data }) => verifyGoogleMcp(context.userId, data.app, true));
