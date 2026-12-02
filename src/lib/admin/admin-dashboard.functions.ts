import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  fetchAdminDailyTokenUsage,
  fetchAdminKpiSummary,
  fetchAdminTokenOverview,
  updateAdminTokenReserve,
} from "./admin-dashboard.server";

const setReserveSchema = z.object({
  totalTokens: z.number().int().min(0).max(100_000_000_000),
});

const dailyUsageSchema = z.object({
  days: z.number().int().min(1).max(90).optional(),
});

/** Admin-only: loads global token reserve and per-account consumption directly via service role. */
export const getAdminTokenOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => fetchAdminTokenOverview(context.userId));

/** Admin-only: updates or initializes the global token reserve row and logs an audit event. */
export const setAdminTokenReserve = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => setReserveSchema.parse(input))
  .handler(async ({ data, context }) => updateAdminTokenReserve(context.userId, data.totalTokens));

/** Admin-only: aggregates daily token consumption across agents, squads, influencer, and WhatsApp. */
export const getAdminDailyTokenUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => dailyUsageSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => fetchAdminDailyTokenUsage(context.userId, data.days ?? 30));

/** Admin-only: returns comprehensive platform-wide KPIs across finance, users, tokens, AI production, and health. */
export const getAdminKpiSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => fetchAdminKpiSummary(context.userId));
