import { describe, expect, it } from "vitest";
import {
  parseReelsRequest,
  projectForChatVariation,
  REELS_CHAT_LAYOUTS,
} from "@/lib/reels/reels-chat";
import {
  defaultDesign,
  EMPTY_BRIEF,
  type ReelsContent,
  type ReelsProject,
} from "@/lib/reels/reels-types";

function content(count: number): ReelsContent {
  return {
    productionPlan: "Plano",
    strategy: {
      hook: "",
      promise: "",
      structure: "",
      duration: "15s",
      rhythm: "",
      editing: "",
      callToAction: "",
      audience: "",
      performanceReasons: "",
    },
    variations: Array.from({ length: count }, (_, index) => ({
      name: `Reel ${index + 1}`,
      hook: `Gancho ${index + 1}`,
      onScreenText: `Texto ${index + 1}`,
      voiceover: "",
      scenes: [],
      editing: "",
      cta: `CTA ${index + 1}`,
    })),
    copies: [],
  };
}

function project(count: number): ReelsProject {
  return {
    id: "base",
    user_id: "user",
    title: "Dualidade",
    status: "aguardando_revisao",
    template_id: null,
    brief: { ...EMPTY_BRIEF, videoCount: count },
    content: content(count),
    media: {},
    design: defaultDesign(),
    caption: "Legenda",
    hashtags: [],
    selected_variation: 0,
    duration_seconds: 15,
    version: 1,
    quality: {},
    export_path: null,
    cover_path: null,
    export_mime_type: null,
    created_at: "",
    updated_at: "",
  };
}

describe("pedido conversacional de Reels", () => {
  it("entende cinco Reels de dualidade e começa com tela dividida vertical", () => {
    expect(parseReelsRequest("Crie 5 reels de dualidade com textos fortes")).toEqual({
      videoCount: 5,
      layout: "split-vertical",
    });
  });

  it("oferece exatamente quatro modelos visuais", () => {
    expect(REELS_CHAT_LAYOUTS.map((layout) => layout.id)).toEqual([
      "split-vertical",
      "split-horizontal",
      "picture-in-picture",
      "single",
    ]);
  });

  it("separa cinco roteiros em cinco projetos com seus próprios textos", () => {
    const projects = Array.from({ length: 5 }, (_, index) =>
      projectForChatVariation(project(5), index, "aprovado"),
    );
    expect(projects.map((item) => item.title)).toEqual(
      [1, 2, 3, 4, 5].map((index) => `Dualidade — Reel ${index}`),
    );
    expect(projects.map((item) => item.design.hook)).toEqual(
      [1, 2, 3, 4, 5].map((index) => `Gancho ${index}`),
    );
    expect(projects.every((item) => item.status === "aprovado")).toBe(true);
  });
});
