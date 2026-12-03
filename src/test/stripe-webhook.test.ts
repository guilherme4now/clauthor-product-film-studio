import { afterEach, describe, expect, it } from "vitest";
import { handler } from "@/lib/backend/handlers/stripe-webhook.server";

const originalSecret = process.env.STRIPE_WEBHOOK_SECRET;

afterEach(() => {
  if (originalSecret === undefined) {
    delete process.env.STRIPE_WEBHOOK_SECRET;
  } else {
    process.env.STRIPE_WEBHOOK_SECRET = originalSecret;
  }
});

describe("stripe-webhook handler hardening", () => {
  it("rejects non-POST requests with 405 JSON", async () => {
    const res = await handler(new Request("https://example.com/api/public/stripe/webhook", { method: "GET" }));
    expect(res.status).toBe(405);
    expect(await res.json()).toEqual({ error: "Method not allowed" });
  });

  it("rejects unsigned POST requests with 400 JSON before touching DB", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const res = await handler(
      new Request("https://example.com/api/public/stripe/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Missing Stripe signature" });
  });

  it("returns 503 JSON cleanly when webhook secret cannot be loaded", async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const res = await handler(
      new Request("https://example.com/api/public/stripe/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "stripe-signature": "t=1700000000,v1=deadbeef",
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Stripe webhook secret not configured" });
  });

  it("rejects invalid signatures with 401 JSON when secret is configured", async () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret_123";
    const now = Math.floor(Date.now() / 1000);
    const res = await handler(
      new Request("https://example.com/api/public/stripe/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "stripe-signature": `t=${now},v1=0000000000000000000000000000000000000000000000000000000000000000`,
        },
        body: '{"id":"evt_1","type":"checkout.session.completed"}',
      }),
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Invalid Stripe signature" });
  });
});
