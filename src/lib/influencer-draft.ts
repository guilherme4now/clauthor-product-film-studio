import { isSharedBrandProductPath } from '@/lib/branding/brand-project-media';
import type { CampaignBrief } from '@/lib/influencer-campaign';
import type { Database, Json } from '@/integrations/supabase/types';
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
  /** Unsaved-to-generation review choices, stored in the same owner-scoped draft. */
  reviewBrief?: CampaignBrief;
  ugcSetup?: {
    mode: 'express' | 'custom';
    expressStep: 1 | 2;
    avatarId: string;
    useOwnFace: boolean;
    avatarEdits: Record<string, Partial<InfluencerAnswers>>;
    styleId: string;
    videoDirection: string;
  };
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

export async function saveDraft(draft: InfluencerDraft, expectedOwner?: string): Promise<InfluencerDraft> {
  if (expectedOwner && await currentUserId() !== expectedOwner) throw new Error('A conta mudou. Entre novamente para salvar este rascunho.');
  const payload = {
    current_step: draft.currentStep,
    product: { ...draft.product, ...(draft.brandProjectId ? { brandProjectId: draft.brandProjectId } : {}) } as unknown as NonNullable<Json>,
    influencer: draft.influencer as unknown as NonNullable<Json>,
    product_image_path: draft.productImagePath,
    reference_image_path: draft.referenceImagePath,
    updated_at: new Date().toISOString(),
  };

  if (draft.id) {
    let query = supabase.from('influencer_drafts').update(payload).eq('id', draft.id);
    if (expectedOwner) query = query.eq('user_id',expectedOwner);
    const { data, error } = await (draft.brandProjectId ? query.eq('product->>brandProjectId', draft.brandProjectId) : query.is('product->>brandProjectId', null)).select('id').maybeSingle();
    if (error || !data) throw new Error('Não foi possível salvar o rascunho. Tente novamente.');
    return draft;
  }

  const insertPayload: Database['public']['Tables']['influencer_drafts']['Insert'] = {...payload,...(expectedOwner ? {user_id:expectedOwner} : {})};
  const { data, error } = await supabase
    .from('influencer_drafts')
    .insert(insertPayload)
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

/** Decode every upload, even if the browser claims JPEG/PNG. Normalize WebP,
 * mislabeled and oversized images before exposing them to the video provider. */
export async function toJpegOrPng(file: File): Promise<File> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const png = header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47;
  let bitmap: ImageBitmap | HTMLImageElement | null = typeof createImageBitmap === 'function' ? await createImageBitmap(file).catch(() => null) : null;
  let previewUrl: string | undefined;
  if (!bitmap) {
    // Browser compatibility: some mobile browsers do not implement createImageBitmap.
    previewUrl = URL.createObjectURL(file);
    const image = new Image();
    bitmap = await new Promise<HTMLImageElement | null>(resolve => {
      const timer = setTimeout(() => resolve(null), 10000);
      image.onload = () => { clearTimeout(timer); resolve(image); };
      image.onerror = () => { clearTimeout(timer); resolve(null); };
      image.src = previewUrl!;
    });
  }
  if (!bitmap) { if (previewUrl) URL.revokeObjectURL(previewUrl); throw new Error('A imagem não pôde ser aberta. Escolha outra foto em JPG, PNG ou WebP.'); }
  try {
    if (!bitmap.width || !bitmap.height) throw new Error('A imagem está vazia. Escolha outra foto.');
    const mime = jpeg ? 'image/jpeg' : png ? 'image/png' : null;
    const base = file.name.replace(/\.[^.]+$/, '') || 'imagem';
    const largestSide = Math.max(bitmap.width, bitmap.height);
    if (mime && largestSide <= 4096 && file.size <= MAX_IMAGE_SIZE) {
      return new File([file], `${base}.${mime === 'image/png' ? 'png' : 'jpg'}`, { type: mime });
    }
    const scale = Math.min(1, 4096 / largestSide);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não consegui converter a imagem. Envie uma foto em JPG ou PNG.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob || blob.type !== 'image/jpeg' || blob.size > MAX_IMAGE_SIZE) throw new Error('Não consegui preparar a imagem. Envie uma foto menor em JPG ou PNG.');
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } finally { if ('close' in bitmap) bitmap.close(); if (previewUrl) URL.revokeObjectURL(previewUrl); }
}

export async function uploadInfluencerImage(original: File, kind: 'product' | 'reference'): Promise<string> {
  if (!original.type.startsWith('image/')) throw new Error('Use uma imagem PNG, JPG ou WebP.');
  if (original.size > MAX_IMAGE_SIZE) throw new Error('A imagem deve ter no máximo 10MB.');
  const file = await toJpegOrPng(original);

  const userId = await currentUserId();
  const ext = file.type === 'image/png' ? 'png' : 'jpg';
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
