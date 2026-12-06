import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  dispatchGrowthCampaign,
  executeRecommendedUserAction,
  fetchAdminGrowthHubSnapshot,
  registerReferralConversion,
  removeAutomationRule,
  removeSmartOffer,
  runGrowthAutomationSweep,
  setGlobalGrowthPause,
  setUserLgpdOptOut,
  updateGrowthFrequencyCap,
  updateReferralConfig,
  upsertAutomationRule,
  upsertGrowthJourney,
  upsertSmartOffer,
} from "./growth-hub.server";
import type {
  AutomationRule,
  BehaviorSegmentKey,
  GrowthCampaign,
  RecommendedActionType,
  ReferralProgramConfig,
  ReferralRecord,
  RetentionJourney,
  SmartOffer,
} from "./growth-engine";

export const getAdminGrowthHubSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => fetchAdminGrowthHubSnapshot(context.userId));

export const toggleAdminGrowthPause = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ paused: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => setGlobalGrowthPause(context.userId, data.paused));

export const setAdminFrequencyCap = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ frequencyCapHours: z.number().int().min(1).max(720) }).parse(input),
  )
  .handler(async ({ data, context }) =>
    updateGrowthFrequencyCap(context.userId, data.frequencyCapHours),
  );

export const saveAdminGrowthJourney = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => input as RetentionJourney)
  .handler(async ({ data, context }) => upsertGrowthJourney(context.userId, data));

export const saveAdminSmartOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => input as SmartOffer)
  .handler(async ({ data, context }) => upsertSmartOffer(context.userId, data));

export const deleteAdminSmartOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ offerId: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => removeSmartOffer(context.userId, data.offerId));

export const saveAdminReferralConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => input as ReferralProgramConfig)
  .handler(async ({ data, context }) => updateReferralConfig(context.userId, data));

export const recordAdminReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        referrerUserId: z.string().min(1),
        referredEmail: z.string().email(),
        status: z.enum(["invited", "signed_up", "paid", "rewarded", "blocked_fraud"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    registerReferralConversion(context.userId, {
      referrerUserId: data.referrerUserId,
      referredEmail: data.referredEmail,
      status: data.status as ReferralRecord["status"],
    }),
  );

export const saveAdminAutomationRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => input as AutomationRule)
  .handler(async ({ data, context }) => upsertAutomationRule(context.userId, data));

export const deleteAdminAutomationRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ ruleId: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => removeAutomationRule(context.userId, data.ruleId));

export const toggleAdminUserOptOut = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ targetUserId: z.string().min(1), optedOut: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) =>
    setUserLgpdOptOut(context.userId, data.targetUserId, data.optedOut),
  );

export const executeAdminRecommendedAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        targetUserId: z.string().min(1),
        actionType: z.string().min(1),
        customNote: z.string().optional(),
        markRecovered: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    executeRecommendedUserAction(context.userId, {
      targetUserId: data.targetUserId,
      actionType: data.actionType as RecommendedActionType,
      customNote: data.customNote,
      markRecovered: data.markRecovered,
    }),
  );

export const runAdminAutomationSweep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ dryRun: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => runGrowthAutomationSweep(context.userId, data.dryRun));

export const sendAdminGrowthCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().optional(),
        name: z.string().min(2),
        mode: z.enum(["manual", "automatic", "scheduled", "recurring"]),
        channel: z.enum(["email", "whatsapp"]),
        segment: z.string().min(1),
        subject: z.string().min(2),
        body: z.string().min(4),
        abTestEnabled: z.boolean(),
        variantBSubject: z.string().optional(),
        variantBBody: z.string().optional(),
        controlGroupPct: z.number().min(0).max(50),
        dispatchMode: z.enum(["draft", "test", "live"]),
        testEmail: z.string().optional(),
        confirmedBulk: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    dispatchGrowthCampaign(context.userId, {
      ...data,
      mode: data.mode as GrowthCampaign["mode"],
      channel: data.channel as GrowthCampaign["channel"],
      segment: data.segment as BehaviorSegmentKey,
    }),
  );
