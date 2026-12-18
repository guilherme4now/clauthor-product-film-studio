import { describe, expect, it } from 'vitest';
import { scopeStudioScenes, sanitizeStudioSceneRefs, studioSelectionAtCapacity } from '@/lib/studio/studio-selection-rules';
import { detectStudioPhotoMime, normalizeStudioPhoto, studioPhotoDecodeError } from '@/lib/studio/studio-photo-format';

const pet = {id:'pet-1', albumId:'pets', subjectType:'pet'};
const baby = {id:'baby-1', albumId:'babies', subjectType:'bebe'};
const product = {id:'product-1', albumId:'products', subjectType:'produto'};
const fileBytes = (text:string) => Uint8Array.from(text, c => c.charCodeAt(0));
describe('Studio regression: category, limit and uploads', () => {
  it('does not carry Pet into Bebê or Produto', () => {
    expect(scopeStudioScenes([pet,baby,product], baby)).toEqual([baby]);
    expect(scopeStudioScenes([pet,baby,product], product)).toEqual([product]);
    expect(sanitizeStudioSceneRefs([pet,baby,product], 'babies')).toEqual([baby]);
  });
  it('rejects same-album references with a different subject', () => {
    expect(scopeStudioScenes([pet, {...baby, albumId:'pets'}], pet)).toEqual([pet]);
  });
  it('caps the selection, allows removing an existing scene and replacing it', () => {
    const rows = Array.from({length:20}, (_,i) => ({...pet,id:'pet-'+i}));
    expect(scopeStudioScenes([...rows,rows[0]],pet)).toHaveLength(15);
    expect(studioSelectionAtCapacity(rows.slice(0,15),rows[15])).toBe(true);
    expect(studioSelectionAtCapacity(rows.slice(0,15),rows[0])).toBe(false);
    expect(studioSelectionAtCapacity(rows.slice(1,15),rows[15])).toBe(false);
    expect(studioSelectionAtCapacity(rows.slice(0,15),baby)).toBe(false);
  });
  it('identifies valid JPEG, PNG, WebP and HEIC/HEIF headers', () => {
    expect(detectStudioPhotoMime(Uint8Array.of(255,216,255,224))).toBe('image/jpeg');
    expect(detectStudioPhotoMime(Uint8Array.of(137,80,78,71,13,10,26,10))).toBe('image/png');
    expect(detectStudioPhotoMime(fileBytes('RIFF0000WEBP'))).toBe('image/webp');
    expect(detectStudioPhotoMime(fileBytes('0000ftypheic0000'))).toBe('image/heic');
    expect(detectStudioPhotoMime(fileBytes('0000ftypmif10000'))).toBe('image/heif');
  });
  it('normalizes a JPEG without filename extension or declared MIME', async () => {
    const normalized = await normalizeStudioPhoto(new File([Uint8Array.of(255,216,255,224)],'download'));
    expect(normalized?.type).toBe('image/jpeg');
    expect(normalized?.name).toBe('download.jpg');
  });
  it('rejects spoofed files and offers a clear HEIC fallback', async () => {
    expect(await normalizeStudioPhoto(new File(['not a JPEG'],'fake.jpg',{type:'image/jpeg'}))).toBeNull();
    expect(detectStudioPhotoMime(new Uint8Array())).toBeNull();
    expect(studioPhotoDecodeError('image/heic')).toContain('JPG');
  });
});
