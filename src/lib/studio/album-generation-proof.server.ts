import { storageProvider, type StorageProvider } from '@/lib/ai/providers.server';

async function proofPath(userId:string, imageDataUrl:string):Promise<string> {
  if (!/^[a-zA-Z0-9_-]+$/.test(userId)) throw new Error('invalid_owner');
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(imageDataUrl));
  const key=Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
  return `users/${userId}/studio-generation-proofs/${key}.json`;
}
export async function recordStudioGenerationProof(userId:string, imageDataUrl:string, clean:boolean, storage:StorageProvider=storageProvider) {
  await storage.writeJson(await proofPath(userId,imageDataUrl),{clean,createdAt:new Date().toISOString()});
}
export async function getStudioGenerationProof(userId:string,imageDataUrl:string,storage:StorageProvider=storageProvider):Promise<{clean:boolean}|null> {
  const proof=await storage.readJson<{clean:boolean}|null>(await proofPath(userId,imageDataUrl),null);
  return typeof proof?.clean==='boolean'?proof:null;
}
