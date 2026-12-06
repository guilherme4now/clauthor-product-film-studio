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

const segmentSchema = z.enum([
  "all",
  "active",
  "inactive_7d",
  "inactive_30d",
  "never_accessed",
  "single_access",
  "declining_usage",
  "high_churn_risk",
  "payment_pending",
  "payment_failed",
  "canceled",
  "recovered",
  "essential",
  "scale",
  "enterprise",
  "engaged_promoters",
]);

const journeySchema = z.object({
  id: z.enum([
    "welcome",
    "first_access",
    "second_access",
    "never_used",
    "single_access",
    "inactive",
    "declining_engagement",
    "churn_risk",
    "payment_pending",
    "payment_failed",
    "subscription_canceled",
    "customer_recovery",
    "product_news",
    "promotions",
    "plan_upgrade",
    "referrals",
  ]),
  name: z.string().min(2).max(120),
  description: z.string().max(400),
  enabled: z.boolean(),
  channel: z.enum(["email", "whatsapp"]),
  targetSegment: segmentSchema,
  triggerLabel: z.string().max(160),
  waitHours: z.number().min(0).max(720),
  cooldownHours: z.number().min(1).max(720),
  subject: z.string().min(2).max(240),
  body: z.string().min(4).max(6000),
  stats: z.object({
    triggered: z.number().min(0),
    sent: z.number().min(0),
    conversions: z.number().min(0),
    lastRunAt: z.string().nullable(),
  }),
});

const smartOfferSchema = z.object({
  id: z.string().max(80),
  name: z.string().min(2).max(140),
  code: z.string().min(2).max(40),
  purpose: z.enum([
    "inactive_recovery",
    "canceled_winback",
    "return_offer",
    "new_user_promo",
    "plan_upgrade",
    "special_campaign",
    "engaged_loyalty",
  ]),
  segment: segmentSchema,
  discountPct: z.number().min(0).max(90),
  bonusTokens: z.number().int().min(0).max(10_000_000),
  bonusDays: z.number().int().min(0).max(365),
  eligiblePlans: z.array(z.string().max(40)).max(10),
  maxRedemptions: z.number().int().min(1).max(1_000_000),
  redemptions: z.number().int().min(0),
  validUntil: z.string().max(40),
  avoidUnnecessaryDiscount: z.boolean(),
  active: z.boolean(),
  createdAt: z.string().max(60),
});

const referralConfigSchema = z.object({
  enabled: z.boolean(),
  rewardType: z.enum(["tokens", "video_credits", "discount_pct", "bonus_days"]),
  referrerRewardAmount: z.number().min(0).max(10_000_000),
  refereeBonusAmount: z.number().min(0).max(10_000_000),
  requirePaidConversion: z.boolean(),
  blockSelfReferral: z.boolean(),
  maxRewardsPerUser: z.number().int().min(1).max(1000),
  shareMessageTemplate: z.string().min(4).max(1000),
});

const automationRuleSchema = z.object({
  id: z.string().max(80),
  name: z.string().min(2).max(160),
  enabled: z.boolean(),
  trigger: z.enum([
    "signup",
    "never_accessed_48h",
    "single_access_5d",
    "inactive_7d",
    "inactive_14d",
    "usage_drop_50pct",
    "churn_high",
    "payment_past_due",
    "subscription_canceled",
    "ticket_opened",
    "referral_paid",
  ]),
  condition: z.object({
    segment: segmentSchema,
    minChurnScore: z.number().min(0).max(100),
    plans: z.array(z.string().max(40)).max(10),
    minDaysInactive: z.number().min(0).max(365),
  }),
  waitHours: z.number().min(0).max(720),
  action: z.enum([
    "send_email",
    "apply_offer",
    "add_segment",
    "remove_campaign",
    "log_event",
    "create_support_task",
    "grant_reward",
    "send_notification",
    "update_customer_status",
  ]),
  actionPayload: z.object({
    subject: z.string().max(240).optional(),
    body: z.string().max(6000).optional(),
    offerId: z.string().max(80).optional(),
    rewardTokens: z.number().int().min(0).max(5_000_000).optional(),
    taskTitle: z.string().max(200).optional(),
    segmentTag: z.string().max(80).optional(),
    statusLabel: z.string().max(80).optional(),
  }),
  resultGoal: z.string().max(240),
  stats: z.object({
    executions: z.number().int().min(0),
    skipped: z.number().int().min(0),
    conversions: z.number().int().min(0),
    lastRunAt: z.string().nullable(),
  }),
});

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
  .inputValidator((input: unknown) => journeySchema.parse(input) as RetentionJourney)
  .handler(async ({ data, context }) => upsertGrowthJourney(context.userId, data));

export const saveAdminSmartOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => smartOfferSchema.parse(input) as SmartOffer)
  .handler(async ({ data, context }) => upsertSmartOffer(context.userId, data));

export const deleteAdminSmartOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ offerId: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data, context }) => removeSmartOffer(context.userId, data.offerId));

export const saveAdminReferralConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => referralConfigSchema.parse(input) as ReferralProgramConfig)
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
  .inputValidator((input: unknown) => automationRuleSchema.parse(input) as AutomationRule)
  .handler(async ({ data, context }) => upsertAutomationRule(context.userId, data));

export const deleteAdminAutomationRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ ruleId: z.string().min(1).max(80) }).parse(input))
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
        customNote: z.string().max(1000).optional(),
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
        id: z.string().max(80).optional(),
        name: z.string().min(2).max(160),
        mode: z.enum(["manual", "automatic", "scheduled", "recurring"]),
        channel: z.enum(["email", "whatsapp"]),
        segment: segmentSchema,
        subject: z.string().min(2).max(240),
        body: z.string().min(4).max(6000),
        abTestEnabled: z.boolean(),
        variantBSubject: z.string().max(240).optional(),
        variantBBody: z.string().max(6000).optional(),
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
