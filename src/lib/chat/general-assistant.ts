import { z } from 'zod';

export const generalChatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(6000),
});

export const generalChatRequestSchema = z.object({
  message: z.string().min(1).max(6000),
  history: z.array(generalChatHistoryItemSchema).max(16).optional(),
  brandContext: z
    .object({
      brandName: z.string().max(120).optional(),
      instagramHandle: z.string().max(80).optional(),
      defaultCta: z.string().max(120).optional(),
    })
    .optional(),
  attachmentNames: z.array(z.string().max(160)).max(8).optional(),
});

export type GeneralChatRequest = z.infer<typeof generalChatRequestSchema>;

export type GeneralChatResult =
  | { ok: true; reply: string; category: string }
  | { ok: false; error: string };
