import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { BRANDING_SEGMENT_GROUPS } from '@/lib/branding/segment-catalog';
import { BRANDING_SEGMENT_IDS, BRANDING_SEGMENT_PROFILES, resolveBrandingSegmentProfile, detectSegmentFromFilenameOrText } from '@/lib/branding/segment-intelligence';
import { BRAND_IDENTITY_BOARD_COLLECTIONS, buildDefaultBrandingPrompt } from '@/lib/branding/admin-branding-catalog';
import { resolveStrictReferenceSegment, isAssetInCollectionScope } from '@/lib/branding/admin-branding-upload-rules';
import { BrandingSegmentOptions } from '@/components/brand-launch/branding-segment-options';

describe('expanded Brand catalog', () => {
  it('has 152 distinct profiles in 15 groups, keeping all original IDs', () => {
    expect(BRANDING_SEGMENT_GROUPS.length).toBe(15);
    expect(BRANDING_SEGMENT_IDS.length).toBe(152);
    expect(new Set(BRANDING_SEGMENT_IDS).size).toBe(152);
    for (const group of BRANDING_SEGMENT_GROUPS) {
      for (const [id, label] of group.entries) {
        expect(resolveBrandingSegmentProfile(label).id).toBe(id);
        expect(resolveBrandingSegmentProfile(id).id).toBe(id);
        expect(BRANDING_SEGMENT_PROFILES[id].visualMotifs.length).toBeGreaterThan(0);
        expect(buildDefaultBrandingPrompt({ title: label, kind: 'reference', segment: id, format: 'feed' })).toContain(label);
      }
    }
  });
  it('keeps brief classification precise and does not mix similar segments', () => {
    expect(resolveStrictReferenceSegment('clínica veterinária')).toBe('veterinaria');
    expect(resolveStrictReferenceSegment('moda fitness')).toBe('moda-fitness');
    expect(detectSegmentFromFilenameOrText('estetica-automotiva.png')).toBe('estetica-automotiva');
    expect(resolveStrictReferenceSegment('nome desconhecido xyz')).toBeNull();
    expect(BRANDING_SEGMENT_PROFILES['odontologia'].curatedPhotoUrl).toBeUndefined();
  });
  it('renders all segment choices in native optgroups', () => {
    render(<select aria-label="Segmento"><BrandingSegmentOptions /></select>);
    expect(screen.getAllByRole('option')).toHaveLength(152);
    expect(screen.getAllByRole('group')).toHaveLength(15);
  });
  it('has eight real local boards with segment-safe publication and provenance', () => {
    expect(BRAND_IDENTITY_BOARD_COLLECTIONS).toHaveLength(8);
    for (const col of BRAND_IDENTITY_BOARD_COLLECTIONS) {
      const asset = col.items[0];
      expect(col.isPublished && asset.isPublished).toBe(true);
      expect(isAssetInCollectionScope(col, asset)).toBe(true);
      expect(existsSync('public' + asset.src)).toBe(true);
      expect(asset.usageAuthorization).toContain('não reproduzir');
    }
  });
});
