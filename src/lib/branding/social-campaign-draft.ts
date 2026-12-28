import { z } from 'zod';
import { SOCIAL_CAMPAIGN_FORMATS, SOCIAL_CAMPAIGN_PILLARS, SOCIAL_TONES_OF_VOICE, type SocialCampaignPostItem } from './social-campaign-15';
import { BRANDING_SEGMENT_IDS } from './segment-intelligence';
import { GENERATION_CACHE_STATES } from './generation-cache';
import { ASSET_APPROVAL_STATUSES } from './reference-library';

const id = z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const text = z.string().max(4000);
const url = z.string().max(8192).regex(/^https?:\/\//i).nullable().optional();
const score = z.number().min(0).max(100);
const report = z.object({
  score, passed: z.boolean(),
  issues: z.array(text).max(30), warnings: z.array(text).max(30),
  suggestions: z.array(text).max(30),
  checks: z.array(z.object({
    key: z.enum(['colors','fonts','logo','contrast','legibility','composition','visual_direction','format','forbidden_elements','text_density','reference_copy_risk']),
    label: text, passed: z.boolean(), score, detail: text,
  })).max(11),
  plainLanguageSummary: text,
});
const item = z.object({
  id, index: z.number().int().min(1).max(15), pillar: z.enum(SOCIAL_CAMPAIGN_PILLARS),
  format: z.enum(SOCIAL_CAMPAIGN_FORMATS), toneOfVoice: z.enum(SOCIAL_TONES_OF_VOICE),
  objective: text, title: text, subtitle: text, artText: text, cta: text, hook: text,
  caption: text, shortVariation: text, storyVariation: text,
  hashtags: z.array(z.string().max(100)).max(15), includeHashtags: z.boolean(),
  calendarDay: text, calendarStage: text, imageSuggestion: text, visualPrompt: z.string().max(16000),
  referenceAssetId: id.optional(), referencePreviewUrl: z.string().max(8192).optional(),
  generationStatus: z.enum(['idle', ...GENERATION_CACHE_STATES]),
  approvalStatus: z.enum(ASSET_APPROVAL_STATUSES), feedback: text.optional(),
  imageUrl: url, generatedAssetId: id.nullable().optional(), provider: text.nullable().optional(),
  model: text.nullable().optional(), estimatedCostUsd: z.number().nonnegative(), savedCostUsd: z.number().nonnegative(),
  brandAdherenceScore: score, consistencyReport: report,
});
const version = z.object({ version: z.number().int().nonnegative(), imageUrl: url, assetId: id.nullable().optional(), at: z.string().max(50) });
export const socialCampaignDraftSchema = z.object({
  schemaVersion: z.literal(1),
  dnaVersion: z.number().int().nonnegative(),
  segment: z.enum(BRANDING_SEGMENT_IDS), campaignTheme: text,
  channelPreset: z.enum(['all','feed','story','reels','carrossel']),
  artQuantity: z.number().int().min(1).max(15),
  toneOfVoice: z.enum(SOCIAL_TONES_OF_VOICE), includeHashtags: z.boolean(),
  selectedCollectionId: z.string().max(100), businessFactsRaw: text,
  items: z.array(item).min(1).max(15).refine(items =>
    new Set(items.map(i=>i.id)).size === items.length && new Set(items.map(i=>i.index)).size === items.length,
    'A campanha não pode conter posições repetidas.'),
  versionHistory: z.record(id, z.array(version).max(5)),
  research: z.object({ status: z.enum(['researched','unavailable']), sources: z.array(z.object({ title: z.string().max(200), url: z.string().max(2048).regex(/^https?:\/\//i) })).max(5) }).optional(),
});
export type SocialCampaignDraft = z.infer<typeof socialCampaignDraftSchema>;
export type ArtVersionRecord = { version: number; imageUrl: string; assetId?: string | null; at: string };

/** Preserve customer work rather than rebuilding paid arts on changing matrix settings. */
export function mergePendingSocialMatrix(current: SocialCampaignPostItem[], next: SocialCampaignPostItem[]): SocialCampaignPostItem[] {
  return next.map(item => {
    const previous = current.find(p => p.id === item.id);
    return previous?.imageUrl || previous?.generatedAssetId ? previous : item;
  });
}

/** Store durable asset IDs, not expiring signed URLs. */
export function serializeSocialCampaignDraft(draft: SocialCampaignDraft): SocialCampaignDraft {
  return socialCampaignDraftSchema.parse({
    ...draft,
    items: draft.items.map(item => ({ ...item, imageUrl: item.generatedAssetId ? null : item.imageUrl })),
    versionHistory: Object.fromEntries(Object.entries(draft.versionHistory).map(([key, versions]) =>
      [key, versions.map(v => ({ ...v, imageUrl: v.assetId ? null : v.imageUrl }))])),
  });
}
