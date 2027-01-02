import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { beginDirectGithub,directGithubStatus,disconnectDirectGithub,finishDirectGithub,previewDirectGithub } from './direct-github.server';
export const directGithubStatusFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(({context})=>directGithubStatus(context.userId));
export const beginDirectGithubFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(({context})=>beginDirectGithub(context.userId));
export const finishDirectGithubFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data:unknown)=>z.object({code:z.string().min(1).max(4096),state:z.string().min(1).max(256)}).strict().parse(data)).handler(({context,data})=>finishDirectGithub(context.userId,data.code,data.state));
export const previewDirectGithubFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(({context})=>previewDirectGithub(context.userId));
export const disconnectDirectGithubFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(({context})=>disconnectDirectGithub(context.userId));
