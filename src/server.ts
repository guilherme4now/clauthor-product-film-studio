import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(self), geolocation=(), payment=(self)",
  "x-xss-protection": "0",
};

const PUBLIC_SSR_CACHEABLE_PATHS = new Set([
  "/",
  "/estudio",
  "/solucoes",
  "/planos",
  "/propostas",
  "/integracoes",
  "/termos",
  "/privacidade",
  "/en",
  "/es",
  "/en/solucoes",
  "/es/solucoes",
  "/en/planos",
  "/es/planos",
  "/en/termos",
  "/es/termos",
  "/en/privacidade",
  "/es/privacidade",
]);

const PUBLIC_SSR_CACHE_TTL_MS = 15_000;
const PUBLIC_SSR_CACHE_MAX_ENTRIES = 32;
const PUBLIC_EDGE_CACHE_CONTROL = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";

type CachedSsrHtml = {
  body: ArrayBuffer;
  status: number;
  contentType: string;
  expiresAt: number;
};

const publicSsrCache = new Map<string, CachedSsrHtml>();
const publicSsrInFlight = new Map<string, Promise<CachedSsrHtml | null>>();

function getPublicCacheKey(request: Request): string | null {
  if (request.method !== "GET") return null;
  if (request.headers.has("authorization")) return null;
  const accept = request.headers.get("accept") ?? "";
  if (accept && !accept.includes("text/html") && !accept.includes("*/*")) return null;

  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }
  if (url.search !== "") return null;
  const pathname = url.pathname.length > 1 && url.pathname.endsWith("/")
    ? url.pathname.slice(0, -1)
    : url.pathname;
  return PUBLIC_SSR_CACHEABLE_PATHS.has(pathname) ? pathname : null;
}

function buildCachedHtmlResponse(entry: CachedSsrHtml, cacheState: "HIT" | "MISS"): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("content-type", entry.contentType);
  headers.set("cache-control", PUBLIC_EDGE_CACHE_CONTROL);
  headers.set("x-ssr-cache", cacheState);
  return new Response(entry.body.slice(0), {
    status: entry.status,
    headers,
  });
}

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const cacheKey = getPublicCacheKey(request);
      if (cacheKey) {
        const now = Date.now();
        const cached = publicSsrCache.get(cacheKey);
        if (cached && now < cached.expiresAt) {
          return buildCachedHtmlResponse(cached, "HIT");
        }

        const inflight = publicSsrInFlight.get(cacheKey);
        if (inflight) {
          const shared = await inflight;
          if (shared) return buildCachedHtmlResponse(shared, "HIT");
        }

        let capturedResponse: Response | null = null;
        const renderTask = (async (): Promise<CachedSsrHtml | null> => {
          const handler = await getServerEntry();
          const rawRes = await handler.fetch(request, env, ctx);
          const normalized = await normalizeCatastrophicSsrResponse(rawRes);
          const contentType = normalized.headers.get("content-type") ?? "";
          const canCache =
            normalized.status === 200 &&
            contentType.includes("text/html") &&
            !normalized.headers.has("set-cookie");

          if (!canCache) {
            capturedResponse = withSecurityHeaders(normalized);
            return null;
          }

          const body = await normalized.arrayBuffer();
          const entry: CachedSsrHtml = {
            body,
            status: normalized.status,
            contentType,
            expiresAt: Date.now() + PUBLIC_SSR_CACHE_TTL_MS,
          };
          if (publicSsrCache.size >= PUBLIC_SSR_CACHE_MAX_ENTRIES && !publicSsrCache.has(cacheKey)) {
            const oldest = publicSsrCache.keys().next().value;
            if (oldest) publicSsrCache.delete(oldest);
          }
          publicSsrCache.set(cacheKey, entry);
          return entry;
        })().finally(() => {
          publicSsrInFlight.delete(cacheKey);
        });

        publicSsrInFlight.set(cacheKey, renderTask);
        const fresh = await renderTask;
        if (fresh) return buildCachedHtmlResponse(fresh, "MISS");
        if (capturedResponse) return capturedResponse;
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(response);
      return withSecurityHeaders(normalized);
    } catch (error) {
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
