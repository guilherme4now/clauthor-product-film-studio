import { createFileRoute } from "@tanstack/react-router";

// Mercado Pago posts Pix payment notifications here; handler re-verifies status directly with Mercado Pago API.
export const Route = createFileRoute("/api/public/mercadopago/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handler } = await import("@/lib/backend/handlers/mercadopago-webhook.server");
        return handler(request);
      },
    },
  },
});
