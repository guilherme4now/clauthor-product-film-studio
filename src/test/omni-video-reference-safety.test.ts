import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateVideo, GatewayError } from "@lovable.dev/ai-gateway";
import { submitOmniFirstVideo } from "@/lib/ai/omni-video.server";

vi.mock("@lovable.dev/ai-gateway", () => ({
  generateVideo: vi.fn(),
  GatewayError: class extends Error { httpStatus = 400; },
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
    mockGenerate.mockImplementation(() => { throw Object.assign(Object.create(GatewayError.prototype), { message: "unsupported", httpStatus: 400 }); });
    const outcome = await submitOmniFirstVideo({ ...base, presenterReference: { base64: "face", mimeType: "image/jpeg" } }).then(() => null, (e: unknown) => e);
    expect(outcome).toBeInstanceOf(GatewayError);
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  it("does not resubmit a job after an ambiguous transport failure", async () => {
    const error = new Error("connection lost");
    mockGenerate.mockImplementation(() => { throw error; });
    expect(await submitOmniFirstVideo(base).then(() => null, e => e)).toBe(error);
    expect(mockGenerate).toHaveBeenCalledTimes(1);
  });

  it("never requests a shorter Veo fallback for an 8-second paid clip", async () => {
    mockGenerate.mockImplementation(() => { throw Object.assign(Object.create(GatewayError.prototype), { message: "unsupported", httpStatus: 400 }); });
    const outcome = await submitOmniFirstVideo(base).then(() => null, (e: unknown) => e);
    expect(outcome).toBeInstanceOf(GatewayError);
    expect(mockGenerate).toHaveBeenCalledTimes(3);
    expect(mockGenerate).toHaveBeenLastCalledWith(expect.objectContaining({
      parameters: expect.objectContaining({ durationSeconds: 8 }),
    }));
  });
});
