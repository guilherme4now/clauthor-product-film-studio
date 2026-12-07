import { describe, expect, it } from "vitest";
import {
  aggregateDailyTokenUsage,
  computeAdminStats,
  computeCampaignSegmentCounts,
  computeRevenueTrend,
  isActivePayingAccount,
  resolveAdminTab,
  resolveTicketReplyStatus,
  safePercent,
} from "@/lib/admin/admin-metrics";

describe("admin helpers", () => {
  it("returns to dashboard when tab query param is cleared or invalid and maps legacy tabs", () => {
    expect(resolveAdminTab(null)).toBe("dashboard");
    expect(resolveAdminTab(undefined)).toBe("dashboard");
    expect(resolveAdminTab("")).toBe("dashboard");
    expect(resolveAdminTab("unknown-tab")).toBe("dashboard");
    expect(resolveAdminTab("sherlock")).toBe("dashboard");
    expect(resolveAdminTab("communication")).toBe("dashboard");
    expect(resolveAdminTab("subs")).toBe("accounts");
    expect(resolveAdminTab("payments")).toBe("accounts");
    expect(resolveAdminTab("agents")).toBe("times");
    expect(resolveAdminTab("production")).toBe("production");
    expect(resolveAdminTab("accounts")).toBe("accounts");
    expect(resolveAdminTab("assistant")).toBe("assistant");
  });

  it("keeps MRR, activeSubs, and ARPU consistent and excludes admins and free essential accounts", () => {
    const now = new Date("2026-06-15T12:00:00Z");
    const rows = [
      {
        id: "admin-1",
        role: "admin",
        plan: "enterprise",
        tokens_used: 5000,
        tokens_limit: 100000,
        created_at: "2026-01-10T00:00:00Z",
        subscription_status: "active",
      },
      {
        id: "free-essential",
        role: "member",
        plan: "essential",
        tokens_used: 0,
        tokens_limit: 50000,
        created_at: "2026-06-12T00:00:00Z",
        subscription_status: "none",
      },
      {
        id: "paid-scale",
        role: "member",
        plan: "scale",
        tokens_used: 12000,
        tokens_limit: 200000,
        created_at: "2026-03-05T00:00:00Z",
        subscription_status: "active",
      },
      {
        id: "paid-enterprise",
        role: "member",
        plan: "enterprise",
        tokens_used: 30000,
        tokens_limit: 500000,
        created_at: "2026-06-02T00:00:00Z",
        subscription_status: "active",
      },
      {
        id: "canceled-scale",
        role: "member",
        plan: "scale",
        tokens_used: 1000,
        tokens_limit: 200000,
        created_at: "2026-02-01T00:00:00Z",
        subscription_status: "canceled",
      },
    ];

    expect(isActivePayingAccount(rows[0])).toBe(false);
    expect(isActivePayingAccount(rows[1])).toBe(false);
    expect(isActivePayingAccount(rows[2])).toBe(true);
    expect(isActivePayingAccount(rows[3])).toBe(true);
    expect(isActivePayingAccount(rows[4])).toBe(false);

    const stats = computeAdminStats(
      rows,
      [
        { id: "t1", status: "open" },
        { id: "t2", status: "resolved" },
      ],
      now,
    );

    expect(stats.activeSubs).toBe(2);
    expect(stats.mrr).toBe(197 + 497);
    expect(stats.arr).toBe((197 + 497) * 12);
    expect(stats.arpu).toBe(Math.round((197 + 497) / 2));
    expect(stats.canceledSubs).toBe(1);
    expect(stats.openTickets).toBe(1);
    expect(stats.resolvedTickets).toBe(1);

    const trend = computeRevenueTrend(rows, now);
    expect(trend).toHaveLength(6);
    expect(trend[trend.length - 1]?.mrr).toBe(stats.mrr);
    expect(trend[trend.length - 1]?.users).toBe(rows.length);
  });

  it("preserves resolved or closed ticket status on follow-up replies instead of reopening", () => {
    expect(resolveTicketReplyStatus({ id: "1", status: "open" }, {})).toBe("in_progress");
    expect(resolveTicketReplyStatus({ id: "2", status: "resolved" }, {})).toBe("resolved");
    expect(resolveTicketReplyStatus({ id: "3", status: "closed" }, {})).toBe("closed");
    expect(resolveTicketReplyStatus({ id: "2", status: "resolved" }, { "2": "closed" })).toBe(
      "closed",
    );
  });

  it("counts trialing accounts under the trial campaign segment", () => {
    const counts = computeCampaignSegmentCounts([
      { plan: "essential", subscription_status: "trialing" },
      { plan: "scale", subscription_status: "active" },
      { plan: "enterprise", subscription_status: "past_due" },
      { plan: "essential", subscription_status: "canceled" },
    ]);

    expect(counts.all).toBe(4);
    expect(counts.trial).toBe(1);
    expect(counts.active).toBe(1);
    expect(counts.past_due).toBe(1);
    expect(counts.canceled).toBe(1);
    expect(counts.essential).toBe(2);
    expect(counts.scale).toBe(1);
    expect(counts.enterprise).toBe(1);
  });

  it("aggregates daily token usage densely over N days and clamps percentages safely", () => {
    const now = new Date("2026-06-15T18:00:00Z");
    const series = aggregateDailyTokenUsage(
      [
        { created_at: "2026-06-15T10:00:00Z", tokens: 1500 },
        { created_at: "2026-06-15T12:00:00Z", tokens: 500 },
        { created_at: "2026-06-13T08:00:00Z", tokens: 3000 },
        { created_at: "2025-01-01T00:00:00Z", tokens: 99999 },
      ],
      5,
      now,
    );

    expect(series).toHaveLength(5);
    expect(series.map((p) => p.day)).toEqual([
      "2026-06-11",
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
      "2026-06-15",
    ]);
    expect(series[2]).toEqual({ day: "2026-06-13", tokens: 3000, runs: 1 });
    expect(series[4]).toEqual({ day: "2026-06-15", tokens: 2000, runs: 2 });

    expect(safePercent(0, 0)).toBe(0);
    expect(safePercent(5, 10)).toBe(50);
    expect(safePercent(150, 100)).toBe(100);
  });
});
