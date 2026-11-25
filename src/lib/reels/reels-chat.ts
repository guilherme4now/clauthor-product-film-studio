import type { ReelsLayout, ReelsProject, ReelsStatus } from "./reels-types";

export type ReelsChatLayout = {
  id: ReelsLayout;
  name: string;
  description: string;
};

export const REELS_CHAT_LAYOUTS: ReelsChatLayout[] = [
  {
    id: "split-vertical",
    name: "Dualidade vertical",
    description: "Duas mídias lado a lado, com texto sobre ambas.",
  },
  {
    id: "split-horizontal",
    name: "Dualidade horizontal",
    description: "Vídeo e imagem divididos em cima e embaixo.",
  },
  {
    id: "picture-in-picture",
    name: "Cena + detalhe",
    description: "Uma mídia principal e a segunda em destaque.",
  },
  {
    id: "single",
    name: "Mídia + texto",
    description: "Uma mídia em tela cheia com fundo atrás do texto.",
  },
];

export function parseReelsRequest(request: string): { videoCount: number; layout: ReelsLayout } {
  const countMatch = request.match(
    /(?:crie|criar|faça|fazer|gere|gerar|produza|produzir)?\s*(\d{1,2})\s*(?:reels?|vídeos?|videos?)/i,
  );
  const parsedCount = countMatch?.[1] ? Number(countMatch[1]) : 1;
  const isDuality = /dualidade|duas mídias|duas midias|tela dividida/i.test(request);
  return {
    videoCount: Math.max(1, Math.min(20, parsedCount)),
    layout: isDuality ? "split-vertical" : "single",
  };
}

/** Applies one script to one project so a reviewed series becomes independent Reels. */
export function projectForChatVariation(
  project: ReelsProject,
  index: number,
  status: ReelsStatus = project.status,
): ReelsProject {
  const variation = project.content.variations?.[index];
  if (!variation) return { ...project, selected_variation: index, status };
  const baseTitle = project.title.replace(/ — Reel \d+$/i, "");
  const total = project.content.variations?.length ?? 1;
  return {
    ...project,
    title: total > 1 ? `${baseTitle} — Reel ${index + 1}` : baseTitle,
    selected_variation: index,
    status,
    design: {
      ...project.design,
      hook: variation.hook,
      middleText: variation.onScreenText,
      captionText: variation.onScreenText,
      cta: variation.cta,
    },
  };
}
