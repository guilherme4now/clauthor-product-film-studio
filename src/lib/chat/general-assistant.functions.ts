import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { generalChatRequestSchema } from './general-assistant';
import { runGeneralChatAssistantServer } from './general-assistant.server';

/** Signed-in only: executes universal ChatGPT/Manus deliverables (proposals, decks, plans, copy, Q&A) directly in chat. */
export const runGeneralChatAssistant = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => generalChatRequestSchema.parse(input))
  .handler(async ({ data }) => runGeneralChatAssistantServer(data));
