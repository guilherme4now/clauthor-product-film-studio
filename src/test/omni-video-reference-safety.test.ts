import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateVideo } from "@lovable.dev/ai-gateway";
import { submitOmniFirstVideo } from "@/lib/ai/omni-video.server";

vi.mock("@lovable.dev/ai-gateway", () => ({
  generateVideo: vi.fn(),
  GatewayError: class extends Error {},
  PaymentRequiredError: class extends Error {},
  RateLimitError: class extends Error {},
}));

const mockGenerate = vi.mocked(generateVideo);
const base = { prompt: "Approved script", aspectRatio: "9:16" as const, durationSeconds: 8, imageBase64: "product", strictDuration: true };

describe("Influencer video reference and paid duration", () => {
  beforeEach(() => mockGenerate.mockReset());

  it("sends both images to Omni, in separate roles", async () => {
    mockGenerate.mockResolvedValue({ id: "job" } as Awaited<ReturnType<typeof generateVideo>>);
    await submitOmniFirstVideo({ ...base, presenterReference: { base64: "face", mimeType: "image/jpeg" } });
    expect(mockGenerate).toHaveBeenCalledWith(expect.objectContaining({
      input: expect.arrayContaining([
        expect.objectContaining({ type: "image", data: "product" }),
        expect.objectContaining({ type: "image", data: "face" }),
      ]),
      response_format: expect.objectContaining({ duration: "8s" }),
    }));
  });

  it("does not discard the presenter when Omni rejects the job", async () => {
    mockGenerate.mockRejectedValue(new Error("unsupported"));
    await expect(submitOmniFirstVideo({ ...base, presenterReference: { base64: "face", mimeType: "image/jpeg" } })).rejects.toThrow();
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  it("never requests a shorter Veo fallback for an 8-second paid clip", async () => {
    mockGenerate.mockRejectedValue(new Error("unavailable"));
    await expect(submitOmniFirstVideo(base)).rejects.toThrow();
    expect(mockGenerate).toHaveBeenCalledTimes(3);
    expect(mockGenerate).toHaveBeenLastCalledWith(expect.objectContaining({
      parameters: expect.objectContaining({ durationSeconds: 8 }),
    }));
  });
});
