import { GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE } from "@/lib/studio/biometric-fidelity-rule";

export type InfluencerLightingOption =
  | "soft daylight"
  | "golden hour"
  | "studio softbox"
  | "window natural light"
  | "warm indoor ambient";

export type InfluencerFramingOption =
  "close-up" | "head-and-shoulders" | "medium portrait" | "full body";

export type InfluencerStyleOption =
  "editorial portrait" | "lifestyle photo" | "beauty campaign" | "candid selfie";

export type InfluencerDetailLevelOption = "natural" | "high" | "extreme but realistic";

export interface InfluencerPhotorealismOptions {
  hasReferenceImage: boolean;
  personaDescription?: string;
  scene?: string;
  lighting?: InfluencerLightingOption | string;
  cameraFraming?: InfluencerFramingOption | string;
  imageStyle?: InfluencerStyleOption | string;
  detailLevel?: InfluencerDetailLevelOption | string;
}

export const INFLUENCER_PHOTOREALISM_NEGATIVE_PROMPT =
  "two heads, double head, extra head, conjoined head, duplicated face, cloned person, extra limbs, fused bodies, deformed hands, extra fingers, missing fingers, plastic skin, waxy skin, airbrushed skin, poreless skin, fake pores, crater-like pores, skin holes, excessive acne, harsh skin sharpening, oversharpening, excessive clarity, crunchy texture, uncanny face, doll-like face, CGI, 3D render, illustration, beauty filter, face reshaping, body slimming, identity change, altered age, exaggerated eyes, glassy eyes, glowing eyes, painted iris, mismatched eyes, crossed eyes, asymmetrical pupils, malformed iris, extra eyelashes, distorted anatomy, artificial catchlights, fake HDR, oversaturated colors, unrealistic skin reflections, blur, low resolution, compression artifacts, invented facial details";

export const INFLUENCER_VIDEO_NEGATIVE_PROMPT = [
  "text, subtitles, captions, titles, banners, ribbons, lower thirds, UI overlays, social media icons, TikTok icons, Instagram buttons, heart icons, emojis, stickers, floating badges, price tags, picture-in-picture, frames, borders, split screen, graphic design elements, watermarks, changed packaging, changed logo, deformed hands, extra fingers, face morphing, mannequin, jitter, abrupt cuts",
  INFLUENCER_PHOTOREALISM_NEGATIVE_PROMPT,
].join(", ");

const SHARED_GOAL_BLOCK = `GOAL:
Make the image look like a real, high-resolution photograph captured by a professional portrait photographer—not a 3D render, illustration, beauty filter, or AI-generated image. Prioritize believable human anatomy, natural skin, realistic eyes, and physically plausible lighting.`;

const SHARED_SKIN_BLOCK = `SKIN — NATURAL MICRODETAIL:
Render authentic human skin with fine, subtle pores visible at close viewing distance, delicate skin grain, natural tonal variation, tiny vellus hairs where appropriate, realistic under-eye texture, and gentle transitions between highlights and shadows. Preserve natural imperfections and the subject’s real skin characteristics. Keep the skin hydrated and lifelike, not airbrushed, waxy, plastic, overly smooth, or excessively sharpened. Pores must look like natural pores—not holes, craters, scars, or strong acne texture. Avoid artificial clarity or exaggerated microcontrast.`;

const SHARED_EYES_BLOCK = `EYES — HIGH-FIDELITY DETAIL:
Render anatomically natural eyes with a sharply defined iris, delicate radial iris fibers, subtle color variation within the iris, a crisp pupil, realistic limbal ring, natural sclera with faint organic detail, and small physically plausible catchlights that match the scene’s lighting. Keep both eyes aligned, symmetric in gaze, and consistent with the original expression. The eyes must remain natural—not glassy, glowing, oversized, or unnaturally sharp.`;

const SHARED_REALISM_BLOCK = `PHOTOGRAPHIC REALISM:
Use physically plausible lighting, realistic skin subsurface scattering, soft natural shadow transitions, accurate color response, subtle lens characteristics, realistic depth of field, and fine photographic detail. Maintain natural facial proportions and lifelike texture across the entire image. Preserve believable hair strands, eyelashes, eyebrows, lips, and fabric texture. Keep details coherent at both normal viewing size and close inspection.`;

const SHARED_IMPORTANT_BLOCK = `IMPORTANT:
Photorealism must come from coherent lighting, anatomy, and texture—not from excessive sharpness. Do not add details that are not supported by the reference. If a feature is unclear or low-resolution, keep it plausible and natural rather than inventing an extreme detail.`;

/**
 * Reusable hyper-realism block applied across Albums, Scene Swap, Carousels,
 * Influencer UGC, and Commercial Ad Videos so every visual uses the exact same
 * photographic skin, eye, lighting, 85mm full-frame, and anti-CGI standards.
 */
export const UNIVERSAL_PHOTOREALISM_DIRECTIVE = [
  SHARED_GOAL_BLOCK,
  SHARED_SKIN_BLOCK,
  SHARED_EYES_BLOCK,
  SHARED_REALISM_BLOCK,
  'CAMERA / FINISH: Premium editorial portrait/commercial photography, full-frame camera look, natural 85mm lens perspective, accurate focus, balanced exposure, realistic color grading, high detail without oversharpening, subtle natural imperfections.',
  SHARED_IMPORTANT_BLOCK,
  `STRICT AVOIDANCE (NEGATIVE CONSTRAINTS): ${INFLUENCER_PHOTOREALISM_NEGATIVE_PROMPT}.`,
].join('\n\n');

/**
 * Builds the hyper-realistic Influencer IA portrait prompt, faithfully preserving
 * every realism directive whether the user uploaded a reference photo or chose automatic mode.
 */
export function buildInfluencerPhotorealisticImagePrompt(
  opts: InfluencerPhotorealismOptions,
): string {
  const lighting = opts.lighting?.trim() || "soft daylight";
  const framing = opts.cameraFraming?.trim() || "head-and-shoulders";
  const style = opts.imageStyle?.trim() || "editorial portrait";
  const detailLevel = opts.detailLevel?.trim() || "high";
  const sceneText = opts.scene?.trim();
  const personaText = opts.personaDescription?.trim();

  const introBlock = opts.hasReferenceImage
    ? `Create an exceptionally photorealistic image of the person shown in the uploaded reference image.

REFERENCE IMAGE — STRICT PRESERVATION:
${GLOBAL_REFERENCE_HUMAN_AND_LIGHT_RULE}
Keep the same number of people and preserve the scene unless the user explicitly requests a change.`
    : `Create an exceptionally photorealistic photograph of a believable, natural adult creator/influencer${personaText ? `: ${personaText}` : ""}.

AUTOMATIC INFLUENCER PERSONA — AUTHENTIC IDENTITY:
Create a real, grounded human presence with natural facial proportions, authentic everyday features, genuine expression, and believable wardrobe. Avoid generic model clichés, synthetic symmetry, or beauty-filter aesthetics.`;

  const sceneBlock = `SCENE:
${sceneText || (opts.hasReferenceImage ? "Preserve the reference image setting, background, lighting, clothing, and composition." : "Natural authentic contemporary lifestyle setting with soft depth of field and believable ambient lighting.")}
LIGHTING: ${lighting}
CAMERA FRAMING: ${framing}
IMAGE STYLE: ${style}
DETAIL LEVEL: ${detailLevel}`;

  const cameraBlock = `CAMERA / FINISH:
Premium ${style} photography, full-frame camera look, natural 85mm portrait perspective (${framing}), accurate focus on the eyes, balanced exposure, realistic color grading, ${detailLevel} detail without oversharpening. The final image should feel candid and human, with subtle natural imperfections.`;

  return [
    introBlock,
    SHARED_GOAL_BLOCK,
    SHARED_SKIN_BLOCK,
    SHARED_EYES_BLOCK,
    SHARED_REALISM_BLOCK,
    sceneBlock,
    cameraBlock,
    SHARED_IMPORTANT_BLOCK,
    `STRICT AVOIDANCE (NEGATIVE CONSTRAINTS): ${INFLUENCER_PHOTOREALISM_NEGATIVE_PROMPT}.`,
  ].join("\n\n");
}

/**
 * Builds the Veo / Higgsfield video prompt for Influencer IA campaigns,
 * embedding the same hyper-realistic skin, eyes, optics, and strict identity preservation rules.
 */
export function buildInfluencerVideoPrompt(params: {
  plan: Record<string, unknown> | null;
  brief: Record<string, unknown> | null;
  durationSeconds: number;
  hasInfluencerReference: boolean;
}): string {
  const { plan, brief, durationSeconds, hasInfluencerReference } = params;
  const criadora = plan?.["criadora"] as Record<string, string> | undefined;
  const roteiro = plan?.["roteiro"] as Record<string, unknown> | undefined;
  const scenes = (roteiro?.["cenas"] as Record<string, string>[]) ?? [];
  const sceneText = scenes
    .map(
      (scene) =>
        `${scene["acao"] ?? ""}${scene["fala"] ? ` Speaks naturally to camera in Brazilian Portuguese: "${scene["fala"]}"` : ""}. Expression: ${scene["expressao"] ?? "warm, natural, engaging"}.`,
    )
    .join(" ");

  const identityDirective = hasInfluencerReference
    ? "REFERENCE PRESENTER — STRICT PRESERVATION: Preserve the exact recognizable identity, facial structure, age, skin tone, hairstyle, and natural characteristics from the uploaded presenter reference image. Do not reshape the face, beautify into a different person, or morph features across frames."
    : "AUTHENTIC PRESENTER PERSONA: Render a believable, candid, real-looking adult presenter with consistent facial structure and natural human presence across the entire clip—never doll-like, airbrushed, or CGI.";

  const prompt = [
    `Create an exceptionally photorealistic, pure, clean, full-frame ${durationSeconds}-second ${brief?.["format"] === "horizontal" ? "horizontal 16:9" : "vertical 9:16"} raw camera video of an adult presenter speaking naturally to camera while presenting the exact product from the reference photo.`,
    "PURE CLEAN FRAME — ABSOLUTE RULE: Render ONLY raw, clean, full-bleed camera footage of the person and the physical product. NEVER add ANY text, subtitles, captions, banners, lower-thirds, floating icons, social media buttons, heart/like icons, badges, stickers, price tags, picture-in-picture frames, borders, split-screens, or graphic overlays. The ONLY readable text allowed is the original printed label on the physical product itself.",
    identityDirective,
    "PRODUCT FIDELITY IS THE HIGHEST PRIORITY: Naturally hold or bring into frame the exact physical product from the supplied reference image. Preserve its exact packaging shape, proportions, colors, label, and printed branding; never redesign, rename, replace, or morph it.",
    "REFERENCE DIRECTION — PREMIUM AUTHENTIC UGC: Authentic smartphone creator footage: steady eye-level medium close-up, direct gaze into the lens, conversational Brazilian Portuguese, natural pauses and purposeful hand gestures. Show the product and label clearly, with realistic contact shadows and continuity. No invented personal testimonial or fabricated product result. Favor one continuous take without artificial zooms, robotic gestures or abrupt transitions. Use soft flattering practical light, a believable lived-in professional setting and clean, intimate framing. Adapt the setting, lighting, wardrobe and identity to the approved brief and supplied images; do not copy the example presenter or force a Christmas setting.",
    roteiro?.["gancho"] ? `Opening action: ${String(roteiro["gancho"])}` : "",
    sceneText ? `APPROVED SCRIPT — speak the exact approved Brazilian Portuguese lines, in order, with realistic lip sync and without adding words: ${sceneText}` : "",
    "SKIN — NATURAL MICRODETAIL: Authentic human skin with fine, subtle pores, delicate skin grain, natural tonal variation, realistic under-eye texture, subtle subsurface scattering, and gentle highlight-to-shadow transitions. Keep skin hydrated and lifelike—never plastic, waxy, airbrushed, poreless, or oversharpened.",
    "EYES — HIGH-FIDELITY DETAIL: Anatomically natural eyes with sharply defined iris, delicate radial fibers, crisp pupil, realistic limbal ring, natural sclera, small physically plausible catchlights matching the scene lighting, natural blinking, and aligned symmetric gaze—never glassy, glowing, or oversized.",
    "PHOTOGRAPHIC REALISM & CAMERA: Natural high-end smartphone/lifestyle camera look, realistic focal length and moderate depth of field, soft physically plausible light matching the approved scene, authentic focus on the eyes, believable hair strands, eyelashes, lips, fabric texture, realistic hand anatomy, natural lip-synced Brazilian Portuguese audio, realistic color grading without oversharpening.",
    criadora
      ? `Presenter persona: ${criadora["nome"]}, ${criadora["aparencia"]}. Personality: ${criadora["personalidade"]}.`
      : "",
    brief?.["description"] ? `Scene direction: ${String(brief["description"])}.` : "",
    brief?.["style"] ? `Visual style: ${String(brief["style"])}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return prompt.slice(0, 3800);
}
