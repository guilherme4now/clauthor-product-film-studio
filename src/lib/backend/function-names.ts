/** Backend operations ported from the source app's edge functions. */
export const BACKEND_FUNCTIONS = [
  "analyze-company",
  "approve-execution",
  "generate-influencer-video",
  "gpt-action",
  "health-check",
  "manage-integration",
  "manage-whatsapp",
  "plan-influencer-campaign",
  "route-request",
  "run-agent",
  "run-squad",
  "sherlock-poc",
] as const;

export type BackendFunctionName = (typeof BACKEND_FUNCTIONS)[number];

/** Operations that accept callers without a signed-in session (they authenticate inside the handler). */
export const PUBLIC_BACKEND_FUNCTIONS: readonly BackendFunctionName[] = ["gpt-action"];
