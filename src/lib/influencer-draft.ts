import { isSharedBrandProductPath } from '@/lib/branding/brand-project-media';
import type { CampaignBrief } from '@/lib/influencer-campaign';
import type { Json } from '@/integrations/supabase/types';
import { supabase } from '@/lib/supabase';
import { isOfficialInfluencerReference } from '@/lib/branding/brand-influencer-identity';

const IMAGE_BUCKET = 'squad-attachments';

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const SIGNED_URL_SECONDS = 3600;

export interface ProductAnswers {
  name: string;
  description: string;
  price: string;
  targetAudience: string;
  differentiators: string;
  provableBenefits: string;
  salesLink: string;
  callToAction: string;
  confirmed: boolean;
  /** Saved initial direction for a quick campaign; no generation occurs on load. */
  expressBrief?: CampaignBrief;
}

export interface InfluencerAnswers {
  gender: 'auto' | 'woman' | 'man';
  name: string;
  age: string;
  eyes: string;
  hair: string;
  skinTone: string;
  appearance: string;
  bodyType: string;
  clothing: string;
  personality: string;
  languageAccent: string;
  speechStyle: string;
  extraDetails: string;
  realPersonAuthorized: boolean;
  aiNoticeAccepted: boolean;
}

export interface InfluencerDraft {
  id: string | null;
  /** Scope within this user's existing drafts; persisted in the product JSON, not a new database column. */
  brandProjectId?: string;
  currentStep: number;
  product: ProductAnswers;
  influencer: InfluencerAnswers;
  productImagePath: string | null;
  referenceImagePath: string | null;
}

export const emptyProductAnswers: ProductAnswers = {
  name: '',
  description: '',
  price: '',
  targetAudience: '',
  differentiators: '',
  provableBenefits: '',
  salesLink: '',
  callToAction: '',
  confirmed: false,
};

export const emptyInfluencerAnswers: InfluencerAnswers = {
  gender: 'auto',
  name: '',
  age: '',
  eyes: '',
  hair: '',
  skinTone: '',
  appearance: '',
  bodyType: '',
  clothing: '',
  personality: '',
  languageAccent: '',
  speechStyle: '',
  extraDetails: '',
  realPersonAuthorized: false,
  aiNoticeAccepted: false,
};

export type BrandInfluencerContext = {
  projectId: string;
  brandName: string;
  audience: string;
  tone: string;
  visualDirection: string;
  palette: string[];
};

export function emptyDraft(context?: BrandInfluencerContext): InfluencerDraft {
  return {
    id: null,
    ...(context ? { brandProjectId: context.projectId } : {}),
    currentStep: 1,
    product: { ...emptyProductAnswers, targetAudience: context?.audience || '' },
    influencer: {
      ...emptyInfluencerAnswers,
      speechStyle: context?.tone || '',
      extraDetails: context ? [
        context.visualDirection && `Direção visual do DNA: ${context.visualDirection}`,
        context.palette.length && `Paleta aprovada: ${context.palette.join(', ')}`,
        'Personagem virtual; não apresentar como depoimento real nem inventar benefícios ou resultados.',
      ].filter(Boolean).join('. ') : '',
    },
    productImagePath: null,
    referenceImagePath: null,
  };
}

export function validateProductStep(product: ProductAnswers, hasProductImage: boolean): string[] {
  const errors: string[] = [];
  if (!product.name.trim()) errors.push('Informe o nome do produto.');
  if (!product.description.trim()) errors.push('Descreva o produto.');
  if (!hasProductImage) errors.push('Envie uma foto real e nítida do produto para manter a embalagem fiel no vídeo.');
  if (!product.confirmed) errors.push('Confirme que as informações do produto estão corretas para continuar.');
  return errors;
}

export function validateInfluencerStep(influencer: InfluencerAnswers, hasReferenceImage: boolean): string[] {
  const errors: string[] = [];
  const age = Number(influencer.age);
  if (influencer.age.trim() && (!Number.isInteger(age) || age < 18 || age > 99)) errors.push('A influencer precisa ter entre 18 e 99 anos.');
  if (hasReferenceImage && !influencer.realPersonAuthorized) {
    errors.push('Confirme que você tem autorização para usar a pessoa da foto de referência.');
  }
  if (!influencer.aiNoticeAccepted) errors.push('Confirme que entende que a influencer e os vídeos são gerados por IA.');
  return errors;
}

interface DraftRow {
  id: string;
  current_step: number;
  product: (Partial<ProductAnswers> & { brandProjectId?: string }) | null;
  influencer: Partial<InfluencerAnswers> | null;
  product_image_path: string | null;
  reference_image_path: string | null;
}

function rowToDraft(row: DraftRow): InfluencerDraft {
  const { brandProjectId, ...product } = row.product ?? {};
  return {
    ...(brandProjectId ? { brandProjectId } : {}),
    id: row.id,
    currentStep: row.current_step,
    product: { ...emptyProductAnswers, ...product },
    influencer: { ...emptyInfluencerAnswers, ...row.influencer },
    productImagePath: row.product_image_path,
    referenceImagePath: row.reference_image_path,
  };
}

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('Faça login para continuar.');
  return data.user.id;
}

export async function loadLatestDraft(brandProjectId?: string): Promise<InfluencerDraft | null> {
  const query = supabase
    .from('influencer_drafts')
    .select('id, current_step, product, influencer, product_image_path, reference_image_path');
  const { data, error } = await (brandProjectId ? query.eq('product->>brandProjectId', brandProjectId) : query.is('product->>brandProjectId', null))
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error('Não foi possível carregar seu rascunho.');
  return data ? rowToDraft(data as DraftRow) : null;
}

/** Project-scoped previous campaign drafts, leaving linked scripts and videos intact. */
export async function listBrandInfluencerDrafts(projectId: string): Promise<InfluencerDraft[]> {
  const { data, error } = await supabase.from('influencer_drafts')
    .select('id, current_step, product, influencer, product_image_path, reference_image_path')
    .eq('product->>brandProjectId', projectId)
    .order('updated_at', { ascending: false }).limit(20);
  if (error) throw new Error('Não foi possível carregar o histórico de campanhas.');
  return (data ?? []).map(row=>rowToDraft(row as DraftRow));
}

export async function saveDraft(draft: InfluencerDraft): Promise<InfluencerDraft> {
  const payload = {
    current_step: draft.currentStep,
    product: { ...draft.product, ...(draft.brandProjectId ? { brandProjectId: draft.brandProjectId } : {}) } as unknown as NonNullable<Json>,
    influencer: draft.influencer as unknown as NonNullable<Json>,
    product_image_path: draft.productImagePath,
    reference_image_path: draft.referenceImagePath,
    updated_at: new Date().toISOString(),
  };

  if (draft.id) {
    const query = supabase.from('influencer_drafts').update(payload).eq('id', draft.id);
    const { data, error } = await (draft.brandProjectId ? query.eq('product->>brandProjectId', draft.brandProjectId) : query.is('product->>brandProjectId', null)).select('id').maybeSingle();
    if (error || !data) throw new Error('Não foi possível salvar o rascunho. Tente novamente.');
    return draft;
  }

  const { data, error } = await supabase
    .from('influencer_drafts')
    .insert(payload)
    .select('id')
    .single();
  if (error || !data) throw new Error('Não foi possível salvar o rascunho. Tente novamente.');
  return { ...draft, id: (data as { id: string }).id };
}

export async function deleteDraft(draft: InfluencerDraft): Promise<void> {
  // Never delete media if the supplied draft is outside this project or the user's RLS scope.
  if (draft.id) {
    const query = supabase.from('influencer_drafts').select('id').eq('id', draft.id);
    const { data, error } = await (draft.brandProjectId ? query.eq('product->>brandProjectId', draft.brandProjectId) : query.is('product->>brandProjectId', null)).maybeSingle();
    if (error || !data) throw new Error('Rascunho não encontrado neste projeto.');
  }
  const paths = [draft.productImagePath, draft.referenceImagePath].filter((p): p is string => !!p && !isOfficialInfluencerReference(p) && !isSharedBrandProductPath(p));
  if (paths.length > 0) {
    const { error: storageError } = await supabase.storage.from(IMAGE_BUCKET).remove(paths);
    if (storageError) throw new Error('Não foi possível apagar as imagens do rascunho.');
  }
  if (draft.id) {
    const query = supabase.from('influencer_drafts').delete().eq('id', draft.id);
    const { error } = await (draft.brandProjectId ? query.eq('product->>brandProjectId', draft.brandProjectId) : query.is('product->>brandProjectId', null));
    if (error) throw new Error('Não foi possível apagar o rascunho.');
  }
}

/** The video model only accepts JPEG or PNG, so any other image (WebP, HEIC…) is re-encoded as JPEG. */
async function toJpegOrPng(file: File): Promise<File> {
  if (file.type === 'image/jpeg' || file.type === 'image/png') return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('Não consegui ler essa imagem. Envie uma foto em JPG ou PNG.');
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não consegui converter a imagem. Envie uma foto em JPG ou PNG.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Não consegui converter a imagem. Envie uma foto em JPG ou PNG.');
  const base = file.name.replace(/\.[^.]+$/, '') || 'imagem';
  return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
}

export async function uploadInfluencerImage(original: File, kind: 'product' | 'reference'): Promise<string> {
  if (!original.type.startsWith('image/')) throw new Error('Use uma imagem PNG, JPG ou WebP.');
  if (original.size > MAX_IMAGE_SIZE) throw new Error('A imagem deve ter no máximo 10MB.');
  const file = await toJpegOrPng(original);

  const userId = await currentUserId();
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${userId}/influencer/${kind}-${Date.now()}-${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error('Não foi possível enviar a imagem. Tente novamente.');
  return path;
}

export async function removeInfluencerImage(path: string): Promise<void> {
  // Unlink a shared official portrait from this draft; never delete a version used by campaigns.
  if (isOfficialInfluencerReference(path) || isSharedBrandProductPath(path)) return;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([path]);
  if (error) throw new Error('Não foi possível apagar a imagem.');
}

export async function getInfluencerImageUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
