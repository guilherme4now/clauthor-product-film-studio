import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  adjustAdminVideoCredits,
  fetchAdminCustomers,
  fetchAdminDailyTokenUsage,
  fetchAdminIntegrationsSafe,
  fetchAdminKpiSummary,
  fetchAdminProductionFeed,
  fetchAdminTokenOverview,
  updateAdminTokenReserve,
} from "./admin-dashboard.server";

const setReserveSchema = z.object({
  totalTokens: z.number().int().min(0).max(100_000_000_000),
});

const dailyUsageSchema = z.object({
  days: z.number().int().min(1).max(90).optional(),
});

const adjustVideoCreditsSchema = z.object({
  targetUserId: z.string().uuid(),
  delta: z.number().int().min(-500).max(500),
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

/** Admin-only: returns enriched customer profiles including auth emails, video credits, and WhatsApp status. */
export const getAdminCustomers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => fetchAdminCustomers(context.userId));

/** Admin-only: adds or deducts video credits for a user and logs an audit event. */
export const adjustUserVideoCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adjustVideoCreditsSchema.parse(input))
  .handler(async ({ data, context }) =>
    adjustAdminVideoCredits(context.userId, data.targetUserId, data.delta),
  );

/** Admin-only: returns live operational lists of videos, WhatsApp instances, Reels, and squad runs. */
export const getAdminProductionFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => fetchAdminProductionFeed(context.userId));

/** Admin-only: returns integration configs with secret values masked server-side. */
export const getAdminIntegrationsSafe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => fetchAdminIntegrationsSafe(context.userId));
