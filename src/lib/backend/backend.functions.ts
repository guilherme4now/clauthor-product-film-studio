import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { BACKEND_FUNCTIONS } from "./function-names";
import { dispatchBackendFunction } from "./dispatch.server";

const inputSchema = z.object({
  name: z.enum(BACKEND_FUNCTIONS),
  // JSON body forwarded to the handler, which validates it itself.
  body: z.record(z.string(), z.any()).optional(),
});

/**
 * Single RPC entry point for the ported edge-function handlers. The handler
 * authenticates the caller itself (same contract as the source functions).
 */
export const callBackendFunction = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data }) => {
    const authorization = getRequestHeader("authorization") ?? null;
    return dispatchBackendFunction(data.name, data.body ?? {}, authorization);
  });
