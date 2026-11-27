import { createFileRoute } from "@tanstack/react-router";

// Stripe webhook endpoint — verifies HMAC-SHA256 Stripe-Signature before crediting tokens, video credits, or team subscriptions.
export const Route = createFileRoute("/api/public/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handler } = await import("@/lib/backend/handlers/stripe-webhook.server");
        return handler(request);
      },
    },
  },
});
