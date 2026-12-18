import { describe, expect, it } from 'vitest';
import { buildMonthlyBrandCampaign, currentBrandCampaignMonth, getBrandGrowthServices } from '@/lib/brand-launch/monthly-campaign';

describe('monthly brand campaigns', () => {
  const brand = { brandName: 'Aurora', category: 'pet', primaryColor: '#112233' };
  it('creates 15 unique ideas with month-specific IDs and rotating content', () => {
    const jan = buildMonthlyBrandCampaign(brand, '2027-01');
    const feb = buildMonthlyBrandCampaign(brand, '2027-02');
    expect(jan).toHaveLength(15);
    expect(new Set(jan.map(post => post.id)).size).toBe(15);
    expect(jan.every(post => post.id.startsWith('monthly-2027-01-'))).toBe(true);
    expect(jan[0].visualDirection).not.toBe(feb[0].visualDirection);
    expect(jan[0].headline).not.toBe(feb[0].headline);
    expect(buildMonthlyBrandCampaign(brand, '2027-01')).toEqual(jan);
  });
  it('isolates segment themes and safely handles unknown segments', () => {
    const pet = buildMonthlyBrandCampaign(brand, '2027-01');
    const cafe = buildMonthlyBrandCampaign({...brand, category: 'cafeteria'}, '2027-01');
    expect(pet[0].headline).not.toBe(cafe[0].headline);
    const unknown = buildMonthlyBrandCampaign({...brand, category: 'Metalurgia'}, '2027-01');
    expect(unknown.every(post => !/cafeteria/i.test(post.visualDirection))).toBe(true);
  });
  it('recommends existing services, not unavailable modules', () => {
    expect(getBrandGrowthServices('tech')).toEqual(['creatives','influencer']);
    expect(getBrandGrowthServices('moda')).toEqual(['influencer','creatives']);
  });
  it('uses the Brazilian month at a UTC boundary and rejects invalid dates', () => {
    expect(currentBrandCampaignMonth(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12');
    expect(() => buildMonthlyBrandCampaign(brand, '2027-13')).toThrow();
  });
});
