import { createFileRoute } from "@tanstack/react-router";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export const Route = createFileRoute("/api/public/gpt-action")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handler } = await import("@/lib/backend/handlers/gpt-action.server");
        return handler(request);
      },
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
    },
  },
});
