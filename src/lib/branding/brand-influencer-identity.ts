import { z } from 'zod';
import { isProjectMediaPath, type BrandProjectMedia } from './brand-project-media';
import type { BrandInfluencerContext, InfluencerAnswers, InfluencerDraft } from '@/lib/influencer-draft';

export const brandProjectIdSchema = z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/);
const description = z.string().trim().max(800);
export const brandInfluencerProfileSchema = z.object({
  gender: z.enum(['auto','woman','man']),
  name: z.string().trim().min(1,'Informe o nome da influencer.').max(60),
  age: z.string().trim().refine(age => /^\d{2}$/.test(age) && Number(age) >= 18 && Number(age) <= 99, 'Informe a idade adulta da influencer (18 a 99).'),
  eyes: description, hair: description, skinTone: description, appearance: description, bodyType: description,
  clothing: description,
  personality: z.string().trim().min(1,'Descreva a personalidade.').max(800),
  languageAccent: z.string().trim().min(1,'Informe idioma e sotaque.').max(120),
  speechStyle: z.string().trim().min(1,'Informe o estilo de fala.').max(800),
  extraDetails: z.string().trim().max(2400),
  realPersonAuthorized: z.literal(true),
  aiNoticeAccepted: z.literal(true),
});
export const brandInfluencerIdentitySchema = z.object({
  projectId: brandProjectIdSchema,
  revision: z.string().uuid(),
  savedAt: z.string().datetime(),
  profile: brandInfluencerProfileSchema,
  referencePath: z.string().min(1).max(300),
});
export type BrandInfluencerIdentity = z.infer<typeof brandInfluencerIdentitySchema>;

export function validateOfficialInfluencer(profile: InfluencerAnswers, path: string | null): string[] {
  const errors: string[] = [];
  if (!path) errors.push('Envie ou gere uma foto e escolha-a como referência oficial.');
  if (!profile.realPersonAuthorized) errors.push('Confirme a autorização da imagem de referência.');
  if (!profile.aiNoticeAccepted) errors.push('Confirme que a personagem é gerada por IA.');
  const parsed = brandInfluencerProfileSchema.safeParse(profile);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      if (!['realPersonAuthorized','aiNoticeAccepted'].includes(String(issue.path[0]))) errors.push(issue.message);
    }
  }
  return errors;
}

export function matchesOfficialInfluencer(draft: Pick<InfluencerDraft,'brandProjectId'|'influencer'|'referenceImagePath'>, identity: BrandInfluencerIdentity): boolean {
  if (draft.brandProjectId !== identity.projectId || draft.referenceImagePath !== identity.referencePath) return false;
  const parsed = brandInfluencerProfileSchema.safeParse(draft.influencer);
  return parsed.success && JSON.stringify(parsed.data) === JSON.stringify(brandInfluencerProfileSchema.parse(identity.profile));
}

export function applyOfficialInfluencer(draft: InfluencerDraft, identity: BrandInfluencerIdentity): InfluencerDraft {
  if (draft.brandProjectId !== identity.projectId) throw new Error('Influencer de outro projeto.');
  return { ...draft, influencer: { ...identity.profile }, referenceImagePath: identity.referencePath };
}

/** New campaign, not a rewrite of the draft linked to older scripts/videos. */
export function newBrandInfluencerCampaign(context: BrandInfluencerContext, identity: BrandInfluencerIdentity): InfluencerDraft {
  if (context.projectId !== identity.projectId) throw new Error('Influencer de outro projeto.');
  return {
    id: null, brandProjectId: context.projectId, currentStep: 1,
    product: { name:'', description:'', price:'', targetAudience:context.audience, differentiators:'', provableBenefits:'', salesLink:'', callToAction:'', confirmed:false },
    influencer: { ...identity.profile }, productImagePath: null, referenceImagePath: identity.referencePath,
  };
}

/** Attach the current authorized brand photo to a new campaign only.
 * Existing drafts and videos keep their exact saved reference. */
export function prefillNewCampaignProduct(draft: InfluencerDraft, media: BrandProjectMedia): InfluencerDraft {
  const path = media.product?.storagePath;
  if (draft.id || draft.currentStep !== 1 || draft.productImagePath || !draft.brandProjectId || !path) return draft;
  const owner = path.split('/')[0];
  if (!isProjectMediaPath(owner, draft.brandProjectId, 'product', path)) return draft;
  return { ...draft, productImagePath: path };
}

export function isOfficialInfluencerReference(path: string): boolean {
  return /^[^/]+\/influencer-brand\/[a-zA-Z0-9_-]+\/[a-f0-9-]+\.(?:jpg|png)$/i.test(path);
}
const pathRoot = (userId: string, projectId: string) => `${userId}/influencer-brand/${projectId}/`;
export function officialReferencePath(userId: string, projectId: string, revision: string, extension: 'jpg'|'png'): string {
  return `${pathRoot(userId,projectId)}${revision}.${extension}`;
}
export function isAllowedInfluencerReferenceSource(userId: string, projectId: string, path: string): boolean {
  if (path.includes('..') || path.includes('\\') || path.includes('%')) return false;
  return path.startsWith(`${userId}/influencer/reference-`) || path.startsWith(`${userId}/influencer-ref-`) ||
    (path.startsWith(pathRoot(userId,projectId)) && isOfficialInfluencerReference(path));
}
export function isIdentityReferenceForUser(userId: string, identity: BrandInfluencerIdentity): boolean {
  return ['jpg','png'].some(ext=>identity.referencePath === officialReferencePath(userId,identity.projectId,identity.revision,ext as 'jpg'|'png'));
}

export function brandIdentityPlanFields(profile: BrandInfluencerIdentity['profile']) {
  return {
    nome: profile.name,
    aparencia: [`${profile.age} anos`, profile.gender === 'woman' ? 'mulher adulta' : profile.gender === 'man' ? 'homem adulto' : 'pessoa adulta', profile.appearance,
      profile.eyes && `olhos ${profile.eyes}`, profile.hair && `cabelo ${profile.hair}`, profile.skinTone && `pele ${profile.skinTone}`, profile.bodyType, profile.clothing].filter(Boolean).join(', '),
    personalidade: profile.personality,
    estiloComunicacao: [profile.languageAccent, profile.speechStyle].filter(Boolean).join(' · '),
  };
}
