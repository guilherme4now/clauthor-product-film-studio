import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServiceClient, resetServiceClientCache } from "@/lib/backend/clients.server";
import {
  clearStudioAlbumsCache,
  deleteStudioAlbumSceneServer,
  listPublishedAlbumsServer,
  upsertStudioAlbumServer,
} from "@/lib/studio/albums-catalog.server";
import { storageProvider } from "@/lib/ai/providers.server";
import {
  acquireAiQuota,
  clearRateLimitWindows,
  invalidateSubscriptionStatusCache,
} from "@/lib/ai/usage-guard.server";
import {
  fetchAdminTokenOverview,
  invalidateAdminDashboardCache,
  setAdminUserRole,
} from "@/lib/admin/admin-dashboard.server";
import { getPublicCacheKey } from "@/server";

describe("Performance, caching, security & regression safeguards", () => {
  const origUrl = process.env.SUPABASE_URL;
  const origServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    process.env.SUPABASE_URL = "https://perf-test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test_key_1";
    resetServiceClientCache();
    clearStudioAlbumsCache({ includeSignedUrls: true });
    clearRateLimitWindows();
    invalidateSubscriptionStatusCache();
    invalidateAdminDashboardCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (origUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = origUrl;
    if (origServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = origServiceKey;
    resetServiceClientCache();
  });

  it("memoizes createServiceClient() singleton per (URL, key) and recreates on env change", () => {
    const c1 = createServiceClient();
    const c2 = createServiceClient();
    expect(c1).toBe(c2);

    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test_key_2";
    const c3 = createServiceClient();
    expect(c3).not.toBe(c1);
    expect(createServiceClient()).toBe(c3);
  });

  it("eliminates N+1 signed URL calls, avoids negative caching on transient storage errors, and bypasses cache on admin writes (preventing lost updates)", async () => {
    let failStorage = true;
    let storedCatalog = {
      version: 1,
      albums: [
        {
          id: "custom-album-perf",
          slug: "custom-album-perf",
          title: "Perf Test Album",
          subtitle: "Test",
          theme: "Natal",
          subjectType: "produto" as const,
          coverSrc: "",
          showInEstudio: true,
          showInChat: true,
          isPublished: true,
          isBuiltIn: false,
          updatedAt: new Date().toISOString(),
          scenes: [
            {
              id: "s1",
              title: "Scene 1",
              alt: "Scene 1",
              src: "",
              storagePath: "system/studio-albums/images/custom/s1.jpg",
              swapPrompt: "prompt",
              subjectType: "produto" as const,
              categories: ["Natal"],
            },
            {
              id: "s2",
              title: "Scene 2 (dup path)",
              alt: "Scene 2",
              src: "",
              storagePath: "system/studio-albums/images/custom/s1.jpg",
              swapPrompt: "prompt",
              subjectType: "produto" as const,
              categories: ["Natal"],
            },
          ],
        },
      ],
      deletedAlbumIds: [] as string[],
      deletedSceneIds: [] as string[],
    };

    const readJsonSpy = vi.spyOn(storageProvider, "readJson").mockImplementation(async () => {
      if (failStorage) throw new Error("transient storage 503");
      return storedCatalog;
    });
    const writeJsonSpy = vi
      .spyOn(storageProvider, "writeJson")
      .mockImplementation(async (_path, data) => {
        storedCatalog = data as typeof storedCatalog;
      });
    const removeFilesSpy = vi.spyOn(storageProvider, "removeFiles").mockResolvedValue();
    const signedUrlSpy = vi
      .spyOn(storageProvider, "createSignedUrl")
      .mockResolvedValue("https://signed.example/s1.jpg");

    // 1. Transient failure must NOT poison publishedAlbumsCache
    const degraded = await listPublishedAlbumsServer("estudio");
    expect(degraded.some((a) => a.id === "custom-album-perf")).toBe(false);
    expect(readJsonSpy).toHaveBeenCalledTimes(1);

    // 2. Once storage recovers, next call reads fresh catalog and deduplicates signed URLs (2 scenes -> 1 call)
    failStorage = false;
    const recovered = await listPublishedAlbumsServer("estudio");
    expect(recovered.some((a) => a.id === "custom-album-perf")).toBe(true);
    expect(readJsonSpy).toHaveBeenCalledTimes(2);
    expect(signedUrlSpy).toHaveBeenCalledTimes(1);

    // 3. Subsequent read hits TTL cache (0 extra reads/signedUrls)
    await listPublishedAlbumsServer("estudio");
    expect(readJsonSpy).toHaveBeenCalledTimes(2);
    expect(signedUrlSpy).toHaveBeenCalledTimes(1);

    // 4. Admin write mutation MUST bypass cache (read fresh from Storage, preventing cross-isolate lost updates)
    const clientsMod = await import("@/lib/backend/clients.server");
    let isAdmin = true;
    vi.spyOn(clientsMod, "createServiceClient").mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: isAdmin ? { role: "admin" } : null, error: null }),
            }),
          }),
        }),
      }),
    } as never);

    const upsertRes = await upsertStudioAlbumServer("admin-1", {
      id: "custom-album-perf",
      title: "Updated Title",
      theme: "Natal",
      subjectType: "produto",
      showInEstudio: true,
      showInChat: true,
      isPublished: true,
    });
    expect(upsertRes.ok).toBe(true);
    // Bypassed cached store -> readJson count incremented from 2 to 3
    expect(readJsonSpy).toHaveBeenCalledTimes(3);
    expect(writeJsonSpy).toHaveBeenCalledTimes(1);

    // 5. Deleting a scene evicts its storagePath from signedUrlCache
    const delRes = await deleteStudioAlbumSceneServer("admin-1", "custom-album-perf", "s1");
    expect(delRes.ok).toBe(true);
    expect(removeFilesSpy).toHaveBeenCalledWith(["system/studio-albums/images/custom/s1.jpg"]);

    // Restore s1 in storage and clear catalog cache (NOT signedUrlCache):
    // because s1.jpg was evicted by deleteStudioAlbumSceneServer, createSignedUrl must run again (1 -> 2)
    storedCatalog = {
      ...storedCatalog,
      deletedSceneIds: [],
      albums: [
        {
          ...storedCatalog.albums[0],
          scenes: [
            {
              id: "s1-restored",
              title: "Restored Scene",
              alt: "Restored",
              src: "",
              storagePath: "system/studio-albums/images/custom/s1.jpg",
              swapPrompt: "prompt",
              subjectType: "produto",
              categories: ["Natal"],
            },
          ],
        },
      ],
    };
    clearStudioAlbumsCache();
    await listPublishedAlbumsServer("estudio");
    expect(signedUrlSpy).toHaveBeenCalledTimes(2);

    // 6. Revoking admin role takes effect immediately with 0s cache lag
    isAdmin = false;
    const denied = await upsertStudioAlbumServer("admin-1", {
      title: "Unauthorized",
      theme: "Natal",
      subjectType: "produto",
      showInEstudio: true,
      showInChat: true,
      isPublished: true,
    });
    expect(denied.ok).toBe(false);
  });

  it("reserves credits atomically on every request, retries the same reservation ID, fails closed and never caches transient admin errors", async () => {
    let currentStatus = "billing_blocked";
    let rpcError: { message: string } | null = { message: "connection timeout" };
    let roleError: { message: string } | null = null;
    let isAdmin = false;
    let profileReads = 0;
    const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) =>
      rpcError ? { data: null, error: rpcError } : { data: { status: currentStatus }, error: null });
    const fakeClient = {
      from: (table: string) => {
        if (table === "user_roles") {
          return {
            select: () => ({ eq: () => ({ eq: () => ({
              limit: async () => ({ data: roleError ? null : isAdmin ? [{ role: "admin" }] : [], error: roleError }),
            }) }) }),
          };
        }
        profileReads += 1;
        throw new Error("Quota must not read/cache subscription or balances outside the transaction");
      },
      rpc,
    };
    const clientsMod = await import("@/lib/backend/clients.server");
    vi.spyOn(clientsMod, "createServiceClient").mockReturnValue(fakeClient as never);

    const failedClosed = await acquireAiQuota("user-err-1", "scene_swap");
    expect(failedClosed).toMatchObject({ ok: false, code: "quota_unavailable" });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[0][0]).toBe("billing_reserve_ai");
    expect(rpc.mock.calls[1][1]).toEqual(rpc.mock.calls[0][1]); // no duplicate reservation on retry

    rpcError = null;
    const stillBlocked = await acquireAiQuota("user-err-1", "scene_swap");
    expect(stillBlocked).toMatchObject({ ok: false, code: "billing_blocked" });

    currentStatus = "reserved";
    const ids = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const res = await acquireAiQuota("user-batch-1", "scene_swap");
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.reservation.bypassed).toBe(false);
        ids.add(res.reservation.reservationId!);
      }
    }
    expect(ids.size).toBe(5);
    expect(rpc).toHaveBeenCalledTimes(8);
    expect(profileReads).toBe(0);
    currentStatus = "insufficient";
    expect(await acquireAiQuota("user-batch-1", "scene_swap")).toMatchObject({ ok: false, code: "quota_exceeded" });
    currentStatus = "busy";
    expect(await acquireAiQuota("user-batch-1", "scene_swap")).toMatchObject({ ok: false, code: "quota_unavailable" });
    currentStatus = "billing_blocked";
    expect(await acquireAiQuota("user-batch-1", "scene_swap")).toMatchObject({ ok: false, code: "billing_blocked" });

    isAdmin = true;
    roleError = { message: "db blip" };
    expect(await acquireAiQuota("admin-blip-1", "scene_swap")).toMatchObject({ ok: false, code: "billing_blocked" });
    roleError = null;
    const callsBeforeAdmin = rpc.mock.calls.length;
    const adminRes = await acquireAiQuota("admin-blip-1", "scene_swap");
    expect(adminRes.ok && adminRes.reservation.bypassed).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(callsBeforeAdmin);
  });

  it("caches AdminTokenOverview for 20s and revokes admin role immediately across admin-dashboard and usage-guard", async () => {
    let profilesQueries = 0;
    const adminUsers = new Set(["super-admin", "temp-admin"]);

    const fakeClient = {
      from: (table: string) => {
        if (table === "user_roles") {
          return {
            select: () => ({
              eq: (_col: string, uid: string) => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: adminUsers.has(uid) ? { role: "admin" } : null,
                    error: null,
                  }),
                  limit: async () => ({
                    data: adminUsers.has(uid) ? [{ role: "admin" }] : [],
                    error: null,
                  }),
                }),
              }),
            }),
            delete: () => ({
              eq: (_col: string, uid: string) => ({
                eq: async () => {
                  adminUsers.delete(uid);
                  return { error: null };
                },
              }),
            }),
          };
        }
        if (table === "token_reserve") {
          return {
            select: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: { id: "r1", total_tokens: 1_000_000, updated_at: null },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "company_profiles") {
          return {
            select: () => ({
              order: () => ({
                limit: async () => {
                  profilesQueries += 1;
                  return { data: [], error: null };
                },
              }),
              eq: () => ({
                maybeSingle: async () => ({
                  data: { subscription_status: "past_due" },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          insert: async () => ({ error: null }),
        };
      },
      rpc: async () => ({ error: null }),
    };

    const clientsMod = await import("@/lib/backend/clients.server");
    vi.spyOn(clientsMod, "createServiceClient").mockReturnValue(fakeClient as never);

    // Cached token overview hits DB once across two calls
    const ov1 = await fetchAdminTokenOverview("temp-admin");
    const ov2 = await fetchAdminTokenOverview("temp-admin");
    expect(ov1.ok && ov2.ok).toBe(true);
    expect(profilesQueries).toBe(1);

    // Populate usage-guard adminRoleCache for temp-admin
    const bypassBefore = await acquireAiQuota("temp-admin", "scene_swap");
    expect(bypassBefore.ok && bypassBefore.reservation.bypassed).toBe(true);

    // Demote temp-admin -> MUST immediately lose access in BOTH admin-dashboard and usage-guard
    const demote = await setAdminUserRole("super-admin", "temp-admin", false);
    expect(demote.ok).toBe(true);

    const deniedAdmin = await fetchAdminTokenOverview("temp-admin");
    expect(deniedAdmin.ok).toBe(false);

    const deniedQuota = await acquireAiQuota("temp-admin", "scene_swap");
    expect(deniedQuota.ok).toBe(false);
  });

  it("enforces strict public SSR cache key isolation (origin, cookies, auth, query params, private routes)", () => {
    // Public marketing routes keyed by origin + pathname
    expect(
      getPublicCacheKey(new Request("https://app.clauthor.com/", { headers: { accept: "text/html" } })),
    ).toBe("https://app.clauthor.com/");
    expect(
      getPublicCacheKey(
        new Request("https://preview.clauthor.com/estudio/", { headers: { accept: "text/html" } }),
      ),
    ).toBe("https://preview.clauthor.com/estudio");

    // Different origins must never share cache keys
    expect(
      getPublicCacheKey(new Request("https://evil.example/", { headers: { accept: "text/html" } })),
    ).not.toBe(
      getPublicCacheKey(new Request("https://app.clauthor.com/", { headers: { accept: "text/html" } })),
    );

    // Bypass on query string, Authorization, Cookie, non-GET, or non-HTML Accept
    expect(getPublicCacheKey(new Request("https://app.clauthor.com/?ref=1"))).toBeNull();
    expect(
      getPublicCacheKey(
        new Request("https://app.clauthor.com/", { headers: { authorization: "Bearer x" } }),
      ),
    ).toBeNull();
    expect(
      getPublicCacheKey(
        new Request("https://app.clauthor.com/", { headers: { cookie: "sb=1" } }),
      ),
    ).toBeNull();
    expect(getPublicCacheKey(new Request("https://app.clauthor.com/", { method: "POST" }))).toBeNull();
    expect(
      getPublicCacheKey(
        new Request("https://app.clauthor.com/", { headers: { accept: "application/json" } }),
      ),
    ).toBeNull();

    // Private/dynamic routes must NEVER be cached
    for (const p of ["/space", "/admin", "/tokens", "/p/abc123", "/api/public/gpt-action", "/login"]) {
      expect(
        getPublicCacheKey(
          new Request(`https://app.clauthor.com${p}`, { headers: { accept: "text/html" } }),
        ),
      ).toBeNull();
    }
  });

  it("ensures split workspace/modal components explicitly import their required stylesheets", () => {
    const repoRoot = path.resolve(process.cwd());
    const quickModal = fs.readFileSync(
      path.join(repoRoot, "src/components/auth/quick-account-modal.tsx"),
      "utf8",
    );
    expect(quickModal).toContain("@/styles/onboarding-unified.css");
    expect(quickModal).toContain("@/styles/mobile-app-experience.css");

    const unifiedChat = fs.readFileSync(
      path.join(repoRoot, "src/components/studio/unified-studio-chat.tsx"),
      "utf8",
    );
    expect(unifiedChat).toContain("@/styles/onboarding-unified.css");

    const agentLayout = fs.readFileSync(
      path.join(repoRoot, "src/components/shared/agent-workspace-layout.tsx"),
      "utf8",
    );
    expect(agentLayout).toContain("@/styles/workspace.css");
  });
});
