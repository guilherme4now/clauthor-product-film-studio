import { beforeEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ published: vi.fn(), generate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/brand-launch/supabase-repository.server", () => ({
  getServerBrandRepository: () => ({ getPublishedWebsiteBySubdomain: mocks.published }),
}));
vi.mock("@/lib/ai/ai-failover.server", () => ({ generateChatWithFailover: mocks.generate }));
import { Route } from "@/routes/api/public/site-chat";
const post = (
  Route as unknown as {
    server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } };
  }
).server.handlers.POST;
const request = () =>
  new Request("https://clauthor.com/api/public/site-chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      subdomain: "marca",
      message: "Quais serviços?",
      context: { brandName: "Marca intrusa", products: ["Produto falso"] },
    }),
  });
beforeEach(() => {
  mocks.published.mockReset();
  mocks.generate.mockReset();
});
describe("public visitor AI", () => {
  it("does not call AI for unpublished, opted-out or basic hosted sites", async () => {
    mocks.published
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ website: { conciergeEnabled: false } })
      .mockResolvedValueOnce({ website: { importedSite: { basicHosting: true } } });
    expect((await post({ request: request() })).status).toBe(404);
    expect((await post({ request: request() })).status).toBe(403);
    expect((await post({ request: request() })).status).toBe(403);
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("uses published enabled content only; provider failure reports unavailability", async () => {
    mocks.published.mockResolvedValue({
      website: {
        brandName: "Marca real",
        blocks: [
          {
            kind: "products",
            enabled: true,
            items: [{ title: "Serviço real", description: "Informações oficiais" }],
          },
          { kind: "contact", enabled: false, contactEmail: "hidden@example.com" },
        ],
      },
    });
    mocks.generate.mockResolvedValue({ ok: false, text: "" });
    const response = await post({ request: request() });
    expect(await response.json()).toMatchObject({
      ok: false,
      reply: expect.stringContaining("indisponível"),
    });
    const prompt = mocks.generate.mock.calls[0]![0].messages[0].content;
    expect(prompt).toContain("Serviço real");
    expect(prompt).not.toContain("Marca intrusa");
    expect(prompt).not.toContain("Produto falso");
    expect(prompt).not.toContain("hidden@example.com");
  });
});
