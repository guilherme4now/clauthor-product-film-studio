import { describe, expect, it } from "vitest";
import { resolveAdminTab } from "@/lib/admin/admin-metrics";
import {
  DEFAULT_JOURNEYS,
  assignAbBucket,
  canContactUser,
  createDefaultGrowthHubStore,
  evaluateUserBehaviorAndChurnRisk,
  filterUsersBySegment,
  generateReferralCode,
  personalizeTemplate,
  type RawGrowthUserInput,
} from "@/lib/admin/growth-engine";

const NOW = new Date("2026-12-06T12:00:00.000Z");

function makeUser(overrides: Partial<RawGrowthUserInput> = {}): RawGrowthUserInput {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    email: "ana@empresa.com",
    fullName: "Ana Paula",
    companyName: "Studio Ana",
    plan: "scale",
    role: "member",
    subscriptionStatus: "active",
    tokensUsed: 15000,
    tokensLimit: 100000,
    videoCredits: 5,
    createdAt: "2026-11-01T10:00:00.000Z",
    lastSignInAt: "2026-12-05T10:00:00.000Z",
    signInCountEstimate: 8,
    runsLast7d: 6,
    runsPrev7d: 5,
    totalRuns: 20,
    lastActivityAt: "2026-12-05T12:00:00.000Z",
    openTickets: 0,
    onboardingCompleted: true,
    monthlyValueBrl: 397,
    ...overrides,
  };
}

describe("Admin Growth, Retention & Automation Engine", () => {
  it("resolves the new growth admin tab cleanly", () => {
    expect(resolveAdminTab("growth")).toBe("growth");
  });

  it("includes all 16 pre-configured retention journeys", () => {
    expect(DEFAULT_JOURNEYS).toHaveLength(16);
    const ids = new Set(DEFAULT_JOURNEYS.map((j) => j.id));
    expect(ids.has("welcome")).toBe(true);
    expect(ids.has("payment_failed")).toBe(true);
    expect(ids.has("subscription_canceled")).toBe(true);
    expect(ids.has("referrals")).toBe(true);
  });

  it("scores healthy active users as low churn risk and suggests referral invite", () => {
    const profile = evaluateUserBehaviorAndChurnRisk(makeUser(), NOW);
    expect(profile.riskLevel).toBe("low");
    expect(profile.behaviorBucket).toBe("healthy");
    expect(profile.recommendedAction).toBe("invite_referral");
  });

  it("detects never-accessed users and recommends guided welcome", () => {
    const profile = evaluateUserBehaviorAndChurnRisk(
      makeUser({
        createdAt: "2026-12-01T10:00:00.000Z",
        lastSignInAt: null,
        lastActivityAt: null,
        totalRuns: 0,
        runsLast7d: 0,
        runsPrev7d: 0,
        tokensUsed: 0,
        signInCountEstimate: 0,
        onboardingCompleted: false,
      }),
      NOW,
    );
    expect(profile.behaviorBucket).toBe("never_accessed");
    expect(profile.recommendedAction).toBe("send_welcome");
    expect(profile.churnScore).toBeGreaterThanOrEqual(55);
  });

  it("detects past_due payments as high/critical risk with payment recovery action", () => {
    const profile = evaluateUserBehaviorAndChurnRisk(
      makeUser({ subscriptionStatus: "past_due", runsLast7d: 0 }),
      NOW,
    );
    expect(["high", "critical"]).toContain(profile.riskLevel);
    expect(profile.recommendedAction).toBe("send_payment_recovery");
    expect(profile.riskFactors.some((r) => r.includes("past_due"))).toBe(true);
  });

  it("detects canceled subscriptions and recommends win-back offer", () => {
    const profile = evaluateUserBehaviorAndChurnRisk(
      makeUser({ subscriptionStatus: "canceled" }),
      NOW,
    );
    expect(profile.behaviorBucket).toBe("canceled");
    expect(profile.riskLevel).toBe("critical");
    expect(profile.recommendedAction).toBe("apply_winback_offer");
  });

  it("filters segments accurately and excludes admin accounts", () => {
    const admin = evaluateUserBehaviorAndChurnRisk(makeUser({ id: "a", role: "admin" }), NOW);
    const failed = evaluateUserBehaviorAndChurnRisk(
      makeUser({ id: "b", subscriptionStatus: "past_due" }),
      NOW,
    );
    const healthy = evaluateUserBehaviorAndChurnRisk(makeUser({ id: "c" }), NOW);

    const allMembers = filterUsersBySegment([admin, failed, healthy], "all");
    expect(allMembers.map((u) => u.id)).toEqual(["b", "c"]);

    const failedOnly = filterUsersBySegment([admin, failed, healthy], "payment_failed");
    expect(failedOnly.map((u) => u.id)).toEqual(["b"]);
  });

  it("personalizes email templates with user variables and referral link", () => {
    const profile = evaluateUserBehaviorAndChurnRisk(makeUser(), NOW);
    const rendered = personalizeTemplate(
      "Oi {{nome}} da {{empresa}} ({{plano}}): {{codigo_indicacao}} -> {{link_indicacao}}",
      profile,
      "https://clauthor.com",
    );
    expect(rendered).toContain("Oi Ana Paula da Studio Ana (Escala)");
    expect(rendered).toContain(profile.referralCode);
    expect(rendered).toContain(`https://clauthor.com/login?ref=${profile.referralCode}`);
  });

  it("generates deterministic referral codes", () => {
    const c1 = generateReferralCode("9f8e7d6c-1234", "João Silva");
    const c2 = generateReferralCode("9f8e7d6c-1234", "João Silva");
    expect(c1).toBe(c2);
    expect(c1).toBe("JOAO-9F8E7D");
  });

  it("enforces global pause, LGPD opt-out, and frequency cap guardrails", () => {
    const store = createDefaultGrowthHubStore();
    expect(canContactUser("u1", NOW, store).allowed).toBe(true);

    store.globalPaused = true;
    expect(canContactUser("u1", NOW, store).allowed).toBe(false);
    store.globalPaused = false;

    store.optOutUserIds.push("u1");
    expect(canContactUser("u1", NOW, store).allowed).toBe(false);
    store.optOutUserIds = [];

    store.lastContactByUser["u1"] = new Date(NOW.getTime() - 10 * 3600_000).toISOString();
    expect(canContactUser("u1", NOW, store).allowed).toBe(false);

    store.lastContactByUser["u1"] = new Date(NOW.getTime() - 72 * 3600_000).toISOString();
    expect(canContactUser("u1", NOW, store).allowed).toBe(true);
  });

  it("assigns deterministic A/B and holdout control buckets", () => {
    const b1 = assignAbBucket("user-123", "camp-1", true, 20);
    const b2 = assignAbBucket("user-123", "camp-1", true, 20);
    expect(b1).toBe(b2);
    expect(["A", "B", "control"]).toContain(b1);
  });
});
