import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServiceClient, resetServiceClientCache } from "@/lib/backend/clients.server";
import {
  clearStudioAlbumsCache,
  listPublishedAlbumsServer,
} from "@/lib/studio/albums-catalog.server";
import { storageProvider } from "@/lib/ai/providers.server";
import {
  acquireAiQuota,
  clearRateLimitWindows,
  invalidateSubscriptionStatusCache,
} from "@/lib/ai/usage-guard.server";

describe("Performance & infrastructure caching safeguards", () => {
  const origUrl = process.env.SUPABASE_URL;
  const origServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    process.env.SUPABASE_URL = "https://perf-test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test_key_1";
    resetServiceClientCache();
    clearStudioAlbumsCache({ includeSignedUrls: true });
    clearRateLimitWindows();
    invalidateSubscriptionStatusCache();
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

  it("deduplicates concurrent listPublishedAlbumsServer calls (singleflight) and eliminates N+1 signed URL calls", async () => {
    const readJsonSpy = vi.spyOn(storageProvider, "readJson").mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return {
        version: 1,
        albums: [
          {
            id: "custom-album-perf",
            slug: "custom-album-perf",
            title: "Perf Test Album",
            subtitle: "Test",
            theme: "Natal",
            subjectType: "produto",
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
                subjectType: "produto",
                categories: ["Natal"],
              },
              {
                id: "s2",
                title: "Scene 2 (dup path)",
                alt: "Scene 2",
                src: "",
                storagePath: "system/studio-albums/images/custom/s1.jpg",
                swapPrompt: "prompt",
                subjectType: "produto",
                categories: ["Natal"],
              },
            ],
          },
        ],
        deletedAlbumIds: [],
        deletedSceneIds: [],
      };
    });

    const signedUrlSpy = vi
      .spyOn(storageProvider, "createSignedUrl")
      .mockResolvedValue("https://signed.example/s1.jpg");

    // 10 concurrent callers should trigger only ONE storage readJson and ONE createSignedUrl
    const results = await Promise.all(
      Array.from({ length: 10 }, () => listPublishedAlbumsServer("estudio")),
    );
    expect(results).toHaveLength(10);
    expect(readJsonSpy).toHaveBeenCalledTimes(1);
    expect(signedUrlSpy).toHaveBeenCalledTimes(1);

    // Subsequent call hits TTL cache with 0 storage/signedUrl calls
    await listPublishedAlbumsServer("estudio");
    expect(readJsonSpy).toHaveBeenCalledTimes(1);
    expect(signedUrlSpy).toHaveBeenCalledTimes(1);

    // Clearing catalog cache (preserving signedUrlCache) re-reads catalog but reuses signed URL
    clearStudioAlbumsCache();
    await listPublishedAlbumsServer("estudio");
    expect(readJsonSpy).toHaveBeenCalledTimes(2);
    expect(signedUrlSpy).toHaveBeenCalledTimes(1);
  });

  it("caches active subscription_status in usage-guard and invalidates cleanly on billing webhook", async () => {
    let profileReads = 0;
    let currentStatus = "active";

    const fakeClient = {
      from: (table: string) => {
        if (table === "user_roles") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                profileReads += 1;
                return { data: { subscription_status: currentStatus }, error: null };
              },
            }),
          }),
        };
      },
      rpc: async () => ({ error: null }),
    };

    const clientsMod = await import("@/lib/backend/clients.server");
    vi.spyOn(clientsMod, "createServiceClient").mockReturnValue(fakeClient as never);

    // 5 consecutive photos in a batch should query company_profiles ONLY ONCE
    for (let i = 0; i < 5; i++) {
      const res = await acquireAiQuota("user-batch-1", "scene_swap");
      expect(res.ok).toBe(true);
    }
    expect(profileReads).toBe(1);

    // Webhook invalidates cache when account becomes past_due -> immediately blocked on next call
    currentStatus = "past_due";
    invalidateSubscriptionStatusCache("user-batch-1");
    const blocked = await acquireAiQuota("user-batch-1", "scene_swap");
    expect(blocked.ok).toBe(false);
    expect(profileReads).toBe(2);
  });
});
