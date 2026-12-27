import { createServiceClient } from '@/lib/backend/clients.server';
import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { storageProvider } from '@/lib/ai/providers.server';
import { brandInfluencerIdentitySchema, brandInfluencerProfileSchema, brandProjectIdSchema, isAllowedInfluencerReferenceSource, isIdentityReferenceForUser, officialReferencePath, type BrandInfluencerIdentity } from './brand-influencer-identity';

const BUCKET = 'squad-attachments';
const storeRoot = (userId: string, projectId: string) => `users/${encodeURIComponent(userId)}/brand-launch/influencer/${projectId}`;
async function ownedRoot(userId: string, projectId: string) {
  brandProjectIdSchema.parse(projectId);
  if (!await getServerBrandRepository().getProject(userId, projectId)) throw new Error('Projeto de marca não encontrado.');
  return storeRoot(userId, projectId);
}

async function readIdentity(path: string, userId: string, projectId: string): Promise<BrandInfluencerIdentity | null> {
  const { data, error } = await createServiceClient().storage.from(BUCKET).download(path);
  if (error) {
    const status = String((error as {statusCode?: string|number}).statusCode ?? '');
    if (status === '404' || /object not found/i.test(error.message)) return null;
    throw new Error('Não foi possível carregar a identidade oficial.');
  }
  if (!data) throw new Error('Identidade oficial indisponível.');
  const identity = brandInfluencerIdentitySchema.parse(JSON.parse(await data.text()));
  if (identity.projectId !== projectId || !isIdentityReferenceForUser(userId,identity)) throw new Error('Identidade inválida para este projeto.');
  return identity;
}

export async function loadBrandInfluencerIdentity(userId: string, projectId: string) {
  const root = await ownedRoot(userId,projectId);
  return readIdentity(`${root}/current.json`,userId,projectId);
}

export async function loadBrandInfluencerVersion(userId: string,projectId: string,revision: string) {
  const root = await ownedRoot(userId,projectId);
  if (!/^[a-f0-9-]{36}$/i.test(revision)) throw new Error('Versão inválida da influencer.');
  const identity = await readIdentity(`${root}/${revision}.json`,userId,projectId);
  if (!identity || identity.revision !== revision) throw new Error('Versão oficial da influencer indisponível.');
  return identity;
}

export async function saveBrandInfluencerIdentity(userId: string, projectId: string, profileInput: unknown, sourcePath: string): Promise<BrandInfluencerIdentity> {
  const root = await ownedRoot(userId,projectId);
  const profile = brandInfluencerProfileSchema.parse(profileInput);
  if (!isAllowedInfluencerReferenceSource(userId,projectId,sourcePath)) throw new Error('Envie uma imagem de referência deste projeto.');
  const current = await readIdentity(`${root}/current.json`,userId,projectId);
  if (current && current.referencePath === sourcePath && JSON.stringify(current.profile) === JSON.stringify(profile)) return current;
  const blob = await storageProvider.downloadBinary(sourcePath);
  if (!blob || blob.bytes.length > 10 * 1024 * 1024) throw new Error('Foto indisponível ou maior que 10MB.');
  const bytes = blob.bytes;
  const png = bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((byte,i)=>bytes[i]===byte);
  const jpg = bytes.length >= 3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  if (!png && !jpg) throw new Error('Use uma foto oficial JPG ou PNG.');
  const revision = crypto.randomUUID();
  const referencePath = officialReferencePath(userId,projectId,revision,png?'png':'jpg');
  await storageProvider.uploadBinary(referencePath,bytes,png?'image/png':'image/jpeg');
  const identity: BrandInfluencerIdentity = {projectId,revision,savedAt:new Date().toISOString(),profile,referencePath};
  await storageProvider.writeJson(`${root}/${revision}.json`,identity);
  await storageProvider.writeJson(`${root}/current.json`,identity);
  return identity;
}
