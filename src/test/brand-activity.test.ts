import { describe, expect, it } from 'vitest';
import { deriveBrandActivity, INITIAL_BRAND_ACTIVITY, BRAND_AGENTS } from '@/lib/brand-launch/brand-activity';
import type { BrandProgressRun } from '@/lib/brand-launch/brand-activity';
import type { BrandStep } from '@/lib/brand-launch/domain';
const run = (steps: BrandStep[], status: BrandProgressRun['status'] = 'running'): BrandProgressRun => ({ id: 'run', steps, status });

describe('Brand Studio activity', () => {
  it('shows seven available specialists without fabricating a running task', () => {
    expect(BRAND_AGENTS).toHaveLength(7);
    expect(INITIAL_BRAND_ACTIVITY.state).toBe('idle');
    expect(Object.values(INITIAL_BRAND_ACTIVITY.statuses).every(s => s === 'ready')).toBe(true);
  });
  it('uses real processing and completed steps instead of time-driven stages', () => {
    const activity = deriveBrandActivity(run([
      { key: 'understand', status: 'completed' }, { key: 'positioning', status: 'completed' },
      { key: 'names', status: 'processing' }, { key: 'differentiation', status: 'pending' },
      { key: 'trademark', status: 'pending' }, { key: 'domains', status: 'pending' },
    ]), 'pipeline');
    expect(activity.statuses['brand-strategy']).toBe('done');
    expect(activity.statuses['brand-naming']).toBe('working');
    expect(activity.statuses['brand-research']).toBe('queued');
    expect(activity.completed).toBe(2);
    expect(activity.total).toBe(6);
  });
  it('does not mark all future workers done before name approval', () => {
    const activity = deriveBrandActivity(run([{ key: 'names', status: 'completed' },{ key: 'dna', status: 'pending' }], 'awaiting_approval'));
    expect(activity.state).toBe('idle');
    expect(activity.statuses['brand-dna']).toBe('queued');
    expect(activity.summary).toContain('Aguardando');
  });
  it('exposes failures and excludes skipped steps from the progress total', () => {
    const activity = deriveBrandActivity(run([{key:'trademark',status:'skipped'},{key:'domains',status:'skipped'},{key:'identity',status:'failed'}], 'failed'));
    expect(activity.statuses['brand-research']).toBe('skipped');
    expect(activity.statuses['brand-identity']).toBe('failed');
    expect(activity.total).toBe(1);
    expect(activity.state).toBe('idle');
  });
  it('only marks the actual manual editing specialist active', () => {
    const activity = deriveBrandActivity(null,'brand-web','Editando site');
    expect(activity.statuses['brand-web']).toBe('working');
    expect(activity.statuses['brand-strategy']).toBe('ready');
    expect(activity.summary).toBe('Editando site');
  });
});
