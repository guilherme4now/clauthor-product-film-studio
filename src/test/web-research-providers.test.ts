import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gatherLiveWebContext, isSafePublicUrl } from "@/lib/ai/web-search.server";

vi.mock("@/lib/backend/clients.server", () => ({
  createServiceClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) }),
}));
const json = (value: unknown) => new Response(JSON.stringify(value));
const stub = vi.fn();
beforeEach(() => {
  vi.stubEnv("TAVILY_API_KEY", "");
  vi.stubEnv("FIRECRAWL_API_KEY", "");
  vi.stubEnv("SERPER_API_KEY", "");
  stub.mockReset();
  vi.stubGlobal("fetch", stub);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("web research", () => {
  it("blocks private addresses, IP literals, credentials and nonstandard ports", () => {
    for (const url of ["http://127.0.0.1", "http://[::1]", "https://example.com:444", "https://me:pw@example.com", "http://api.internal", "http://0x7f000001", "http://192.168.0.1"]) {
      expect(isSafePublicUrl(url)).toBe(false);
    }
    expect(isSafePublicUrl("https://example.com/")).toBe(true);
  });
  it("does not call a provider during ordinary chat or fetch arbitrary URLs", async () => {
    expect((await gatherLiveWebContext("Olá, tudo bem?")).requested).toBe(false);
    expect((await gatherLiveWebContext("Leia https://example.com/")).sources).toEqual([]);
    expect(stub).not.toHaveBeenCalled();
  });
  it("uses Firecrawl for only two public pages, with no server-side URL fetch", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test");
    stub.mockImplementation(async (_url, options) => json({ success: true, data: { markdown: "Conteúdo real", metadata: { sourceURL: JSON.parse(options.body).url } } }));
    const result = await gatherLiveWebContext("Leia https://example.com/a https://example.com/b https://example.com/c");
    expect(stub).toHaveBeenCalledTimes(2);
    expect(stub.mock.calls.every(([url]) => url === "https://api.firecrawl.dev/v2/scrape")).toBe(true);
    expect(result.provider).toBe("firecrawl");
    expect(result.sources).toHaveLength(2);
  });
  it("reuses Tavily Extract when Firecrawl is not configured", async () => {
    vi.stubEnv("TAVILY_API_KEY", "test");
    stub.mockResolvedValue(json({ results: [{ url: "https://example.com/", raw_content: "Página" }] }));
    expect((await gatherLiveWebContext("Leia https://example.com/")).sources).toHaveLength(1);
    expect(stub.mock.calls[0]?.[0]).toBe("https://api.tavily.com/extract");
  });
  it("tries Serper if Tavily search fails and never reports simulated sources", async () => {
    vi.stubEnv("TAVILY_API_KEY","test"); vi.stubEnv("SERPER_API_KEY","test");
    stub.mockResolvedValueOnce(new Response(null, { status: 429 })).mockResolvedValueOnce(json({ organic: [{ title:"IANA", link:"https://example.com/", snippet:"Example domain" }] }));
    const result = await gatherLiveWebContext("Pesquise o assunto");
    expect(stub).toHaveBeenCalledTimes(2);
    expect(result.provider).toBe("serper");
    expect(result.sources[0]?.title).toBe("IANA");
  });
});
