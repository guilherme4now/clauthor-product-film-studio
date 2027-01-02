import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getAdminMcpUsage } from './mcp-usage.server';
export const getAdminMcpUsageFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({days:z.union([z.literal(1),z.literal(7),z.literal(30)]),accountId:z.string().uuid().optional()}).strict().parse(input)).handler(({context,data})=>getAdminMcpUsage(context.userId,data.days,data.accountId));
