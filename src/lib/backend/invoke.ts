import { FunctionsHttpError } from "@supabase/supabase-js";

import { callBackendFunction } from "./backend.functions";
import type { BackendFunctionName } from "./function-names";

export type InvokeResult<T> = { data: T | null; error: FunctionsHttpError | Error | null };

/**
 * Drop-in replacement for the source app's `supabase.functions.invoke(name, { body })`.
 * Non-2xx responses surface as FunctionsHttpError whose `context` is a Response, as before.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function invokeFunction<T = any>(
  name: BackendFunctionName,
  options: { body?: unknown } = {},
): Promise<InvokeResult<T>> {
  try {
    const { status, json } = await callBackendFunction({ data: { name, body: options.body ?? {} } });
    const payload: unknown = JSON.parse(json);
    if (status >= 200 && status < 300) return { data: payload as T, error: null };
    const context = new Response(JSON.stringify(payload ?? {}), {
      status,
      headers: { "content-type": "application/json" },
    });
    const error = new FunctionsHttpError(context);
    const message =
      payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : error.message;
    error.message = message;
    return { data: null, error };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error(String(error)) };
  }
}
