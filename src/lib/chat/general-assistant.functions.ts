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
      const images: Array<{ mimeType: string; data: string }> = [];
      let totalBytes = 0;
      for (const path of data.imagePaths ?? []) {
        if (!path.startsWith(context.userId + '/home/') || path.includes('..') || path.includes('\\\\')) throw new Error('Referência de imagem inválida.');
        const { data: blob, error } = await context.supabase.storage.from('squad-attachments').download(path);
        if (error || !blob) throw new Error('Não foi possível recuperar a imagem anexada.');
        totalBytes += blob.size;
        if (totalBytes > 10 * 1024 * 1024) throw new Error('As imagens devem somar até 10 MB.');
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const mimeType = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg'
          : bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 ? 'image/png'
          : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP' ? 'image/webp' : '';
        if (!mimeType) throw new Error('Formato de imagem não suportado.');
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        images.push({ mimeType, data: btoa(binary) });
      }
      const { data: savedKit } = await context.supabase.from('reels_brand_kits')
        .select('brand_name, instagram_handle, default_cta, colors')
        .eq('user_id', context.userId).maybeSingle();
      const colors = savedKit?.colors;
      const primary = colors && typeof colors === 'object' && !Array.isArray(colors) ? colors.primary : undefined;
      const brandContext = savedKit ? {
        brandName: savedKit.brand_name || undefined,
        instagramHandle: savedKit.instagram_handle || undefined,
        defaultCta: savedKit.default_cta || undefined,
        primaryColor: typeof primary === 'string' && /^#[0-9a-fA-F]{6}$/.test(primary) ? primary : undefined,
      } : undefined;
      const res = await runGeneralChatAssistantServer({ ...data, brandContext }, images);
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
