import { describe, expect, it } from "vitest";
import {
  buildInfluencerPhotorealisticImagePrompt,
  buildInfluencerVideoPrompt,
  INFLUENCER_PHOTOREALISM_NEGATIVE_PROMPT,
  INFLUENCER_VIDEO_NEGATIVE_PROMPT,
} from "@/lib/influencer-photorealism-prompt";

describe("influencer-photorealism-prompt", () => {
  it("preserves every strict reference, skin, eyes, camera, and negative directive when reference image is uploaded", () => {
    const prompt = buildInfluencerPhotorealisticImagePrompt({
      hasReferenceImage: true,
      scene: "Quarto moderno iluminado com luz quente suave",
      lighting: "golden hour",
      cameraFraming: "close-up",
      imageStyle: "editorial portrait",
      detailLevel: "extreme but realistic",
    });

    expect(prompt).toContain("REFERENCE IMAGE — STRICT PRESERVATION");
    expect(prompt).toContain("SKIN — NATURAL MICRODETAIL");
    expect(prompt).toContain("EYES — HIGH-FIDELITY DETAIL");
    expect(prompt).toContain("PHOTOGRAPHIC REALISM");
    expect(prompt).toContain("85mm portrait perspective");
    expect(prompt).toContain("Quarto moderno iluminado com luz quente suave");
    expect(prompt).toContain("LIGHTING: golden hour");
    expect(prompt).toContain("CAMERA FRAMING: close-up");
    expect(prompt).toContain("DETAIL LEVEL: extreme but realistic");
    expect(prompt).toContain("plastic skin, waxy skin, airbrushed skin");
  });

  it("adapts cleanly for automatic influencer mode while keeping full skin, eyes, and realism directives", () => {
    const prompt = buildInfluencerPhotorealisticImagePrompt({
      hasReferenceImage: false,
      personaDescription: "mulher adulta, 26 anos, cabelo castanho",
    });

    expect(prompt).toContain("AUTOMATIC INFLUENCER PERSONA — AUTHENTIC IDENTITY");
    expect(prompt).toContain("mulher adulta, 26 anos, cabelo castanho");
    expect(prompt).toContain("SKIN — NATURAL MICRODETAIL");
    expect(prompt).toContain("EYES — HIGH-FIDELITY DETAIL");
    expect(prompt).toContain("PHOTOGRAPHIC REALISM");
    expect(prompt).not.toContain("REFERENCE IMAGE — STRICT PRESERVATION");
  });

  it("builds Veo video prompt with strict reference preservation and full photorealism negative prompt", () => {
    const withRef = buildInfluencerVideoPrompt({
      plan: {
        criadora: { nome: "Sofia", aparencia: "cabelo castanho longo", personalidade: "calorosa" },
        roteiro: { gancho: "Segura o produto sorrindo", cenas: [] },
      },
      brief: { format: "vertical", description: "Apresentação natural", style: "lifestyle" },
      durationSeconds: 8,
      hasInfluencerReference: true,
    });

    expect(withRef).toContain("REFERENCE PRESENTER — STRICT PRESERVATION");
    expect(withRef).toContain("SKIN — NATURAL MICRODETAIL");
    expect(withRef).toContain("EYES — HIGH-FIDELITY DETAIL");
    expect(withRef).toContain("PRODUCT FIDELITY IS THE HIGHEST PRIORITY");
    expect(INFLUENCER_VIDEO_NEGATIVE_PROMPT).toContain(INFLUENCER_PHOTOREALISM_NEGATIVE_PROMPT);
  });

  it("applies universal photorealism directives across Album photos, Carousels, and Album videos", async () => {
    const { buildAlbumScenePrompt } = await import("@/lib/studio/album-image");
    const { buildAlbumVisualContext } = await import("@/lib/studio/album-visual-context");
    const { buildEditorialVisualPrompt } = await import("@/lib/studio/carousel-ai");
    const { buildAlbumVideoPrompt } = await import("@/lib/studio/album-video.functions");

    const albumPrompt = buildAlbumScenePrompt({
      productImage: "data:image/png;base64,AAAA",
      sceneIndex: 0,
      sceneCount: 4,
      theme: "Campanha Premium",
      visualContext: buildAlbumVisualContext({ category: "mulher", theme: "Campanha Premium" }),
    });
    expect(albumPrompt).toContain("SKIN — NATURAL MICRODETAIL");
    expect(albumPrompt).toContain("EYES — HIGH-FIDELITY DETAIL");
    expect(albumPrompt).toContain("plastic skin, waxy skin");

    const productPrompt = buildAlbumScenePrompt({
      productImage: "data:image/png;base64,AAAA", sceneIndex: 0, sceneCount: 4,
    });
    expect(productPrompt).toContain("COMMERCIAL PRODUCT OPTICS & FIDELITY");
    expect(productPrompt).toContain("NEVER deform the product");
    expect(productPrompt).not.toContain("SKIN — NATURAL MICRODETAIL");
    expect(productPrompt).not.toContain("MASTER 13-POINT ANATOMICAL");
    expect(productPrompt).toContain("Do not invent a person or face");
    const petPrompt = buildAlbumScenePrompt({
      productImage: "data:image/png;base64,AAAA", sceneIndex: 0, sceneCount: 4,
      visualContext: buildAlbumVisualContext({ category: "pet" }),
    });
    expect(petPrompt).toContain("PET PHOTOGRAPHIC FIDELITY");
    expect(petPrompt).not.toContain("MASTER 13-POINT ANATOMICAL");
    expect(petPrompt).not.toContain("COMMERCIAL PRODUCT OPTICS & FIDELITY");

    const carouselPrompt = buildEditorialVisualPrompt({
      prompt: "Editorial lifestyle portrait holding luxury serum",
      referenceImage: "data:image/png;base64,AAAA",
    });
    expect(carouselPrompt).toContain("REFERENCE IMAGE — STRICT PRESERVATION");
    expect(carouselPrompt).toContain("SKIN — NATURAL MICRODETAIL");

    const albumVideoPrompt = buildAlbumVideoPrompt({
      sceneTitle: "Retrato Editorial",
      subjectCategory: "familia",
      motionStyle: "cinematic",
    });
    expect(albumVideoPrompt).toContain("SKIN — NATURAL MICRODETAIL");
    expect(albumVideoPrompt).toContain("EYES — HIGH-FIDELITY DETAIL");
  });
});
