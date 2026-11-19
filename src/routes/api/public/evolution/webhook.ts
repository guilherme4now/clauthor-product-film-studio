import { createFileRoute } from "@tanstack/react-router";

// Evolution API (WhatsApp) posts message and connection events here; the handler checks the shared secret.
export const Route = createFileRoute("/api/public/evolution/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handler } = await import("@/lib/backend/handlers/evolution-webhook.server");
        return handler(request);
      },
    },
  },
});
