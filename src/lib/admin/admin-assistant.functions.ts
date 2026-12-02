import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { runAdminAssistant } from "./admin-assistant.server";

const adminAssistantSchema = z.object({
  sessionId: z.string().uuid(),
  message: z.string().trim().min(1).max(4000),
});

/** Admin-only server function: answers operational queries via the Lovable AI Gateway. */
export const askAdminAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adminAssistantSchema.parse(input))
  .handler(async ({ data, context }) => runAdminAssistant(context.userId, data));
