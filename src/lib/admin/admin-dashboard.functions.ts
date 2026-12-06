import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  adjustAdminVideoCredits,
  deleteAdminCustomerAccount,
  fetchAdminCustomers,
  fetchAdminDailyTokenUsage,
  fetchAdminIntegrationsSafe,
  fetchAdminKpiSummary,
  fetchAdminProductionFeed,
  fetchAdminTokenOverview,
  sendAdminCustomerPasswordReset,
  setAdminCustomerSuspension,
  setAdminUserRole,
  updateAdminCustomerProfile,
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

const setRoleSchema = z.object({
  targetUserId: z.string().uuid(),
  makeAdmin: z.boolean(),
});

const updateCustomerSchema = z.object({
  targetUserId: z.string().uuid(),
  fullName: z.string().min(1).max(140),
  companyName: z.string().max(140),
  companySegment: z.string().max(120),
});

const suspendCustomerSchema = z.object({
  targetUserId: z.string().uuid(),
  suspended: z.boolean(),
});

const passwordResetSchema = z.object({
  targetUserId: z.string().uuid(),
  email: z.string().email(),
});

const deleteCustomerSchema = z.object({
  targetUserId: z.string().uuid(),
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

/** Admin-only: returns enriched customer profiles including auth emails, last sign-in, ban status, video credits, and WhatsApp status. */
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

/** Admin-only: promotes or demotes a user via the protected user_roles table. */
export const updateAdminUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => setRoleSchema.parse(input))
  .handler(async ({ data, context }) =>
    setAdminUserRole(context.userId, data.targetUserId, data.makeAdmin),
  );

/** Admin-only: edits customer name, company, and segment. */
export const saveAdminCustomerProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateCustomerSchema.parse(input))
  .handler(async ({ data, context }) => updateAdminCustomerProfile(context.userId, data));

/** Admin-only: suspends or reactivates a customer account in Supabase Auth. */
export const toggleAdminCustomerSuspension = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => suspendCustomerSchema.parse(input))
  .handler(async ({ data, context }) =>
    setAdminCustomerSuspension(context.userId, data.targetUserId, data.suspended),
  );

/** Admin-only: generates a password recovery link for a customer. */
export const generateAdminPasswordReset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => passwordResetSchema.parse(input))
  .handler(async ({ data, context }) =>
    sendAdminCustomerPasswordReset(context.userId, data.targetUserId, data.email),
  );

/** Admin-only: permanently deletes a non-admin customer account. */
export const removeAdminCustomerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => deleteCustomerSchema.parse(input))
  .handler(async ({ data, context }) =>
    deleteAdminCustomerAccount(context.userId, data.targetUserId),
  );
