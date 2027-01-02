import { z } from 'zod';

export const CHAT_HISTORY_LIMIT = 16;

export const generalChatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(6000),
});

export const generalChatAttachmentSchema = z.object({
  name: z.string().min(1).max(160),
  content: z.string().min(1).max(14_000),
});

export const generalChatRequestSchema = z.object({
  message: z.string().min(1).max(6000),
  history: z.array(generalChatHistoryItemSchema).max(CHAT_HISTORY_LIMIT).optional(),
  brandProjectId: z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  expectedOwnerId: z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  brandContext: z
    .object({
      brandName: z.string().max(120).optional(),
      instagramHandle: z.string().max(80).optional(),
      defaultCta: z.string().max(120).optional(),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    })
    .optional(),
  attachmentNames: z.array(z.string().max(160)).max(8).optional(),
  attachments: z.array(generalChatAttachmentSchema).max(6).optional(),
  imagePaths: z.array(z.string().min(1).max(512)).max(3).optional(),
  webSearch: z.boolean().optional(),
});

export type GeneralChatRequest = z.infer<typeof generalChatRequestSchema>;

export type GeneralChatResult =
  | {
      ok: true;
      reply: string;
      category: string;
      sources?: Array<{ title: string; url: string }>;
      usedWebSearch?: boolean;
    }
  | { ok: false; error: string };
