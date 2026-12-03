import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { generalChatRequestSchema } from './general-assistant';
import { runGeneralChatAssistantServer } from './general-assistant.server';

/** Signed-in only: executes universal ChatGPT/Manus deliverables with atomic token quota & per-user rate guard. */
export const runGeneralChatAssistant = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => generalChatRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'general_chat');
    if (!quota.ok) return { ok: false as const, error: quota.message };
    try {
      const res = await runGeneralChatAssistantServer(data);
      if (res.ok) {
        const estimatedTokens = Math.ceil((data.message.length + res.reply.length) / 3.5);
        await settleAiQuota(quota.reservation, estimatedTokens);
      } else {
        await releaseAiQuota(quota.reservation);
      }
      return res;
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });
