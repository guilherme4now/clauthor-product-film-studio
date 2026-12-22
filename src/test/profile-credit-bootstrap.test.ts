import { describe, expect, it, vi } from 'vitest';
import { ensureCompanyProfileRow } from '@/lib/account/ensure-profile.server';
import type { AnyClient } from '@/lib/backend/clients.server';

type Result = { data: Record<string, unknown> | null; error: { code: string } | null };
const ok = (data: Result['data']): Result => ({ data, error: null });
function mockDb(reads: Result[], insert: Result = ok(null)) {
  const read = vi.fn().mockImplementation(async () => reads.shift());
  const upsert = vi.fn().mockReturnValue({ select: () => ({ maybeSingle: async () => insert }) });
  const from = vi.fn().mockImplementation(() => ({ select: () => ({ eq: () => ({ maybeSingle: read }) }), upsert }));
  return { db: { from } as unknown as AnyClient, read, upsert };
}
const columns = 'tokens_limit, tokens_used, tokens_reserved, subscription_status';
describe('credit profile initialization', () => {
  it('preserves an existing paid balance and reservations without a write', async () => {
    const paid = { tokens_limit: 750000, tokens_used: 50000, tokens_reserved: 50000 };
    const { db, upsert } = mockDb([ok(paid)]);
    expect(await ensureCompanyProfileRow(db, 'owner', 'demo1@clauthor.com', columns)).toEqual(paid);
    expect(upsert).not.toHaveBeenCalled();
  });
  it('creates a missing regular profile with zero purchased tokens', async () => {
    const { db, upsert } = mockDb([ok(null)], ok({ tokens_limit: 0 }));
    expect(await ensureCompanyProfileRow(db, 'owner', 'demo1@clauthor.com', columns)).toEqual({ tokens_limit: 0 });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ id: 'owner', tokens_limit: 0 }), { onConflict: 'id', ignoreDuplicates: true });
    expect(upsert.mock.calls[0][0]).not.toHaveProperty('role');
  });
  it('returns a concurrent payment without overwriting it', async () => {
    const paid = { tokens_limit: 750000, tokens_used: 0 };
    const { db, upsert, read } = mockDb([ok(null), ok(paid)]);
    expect(await ensureCompanyProfileRow(db, 'owner', null, columns)).toEqual(paid);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('does not create a zero balance when schema, permissions or connectivity fail', async () => {
    const { db, upsert } = mockDb([{ data: null, error: { code: '42703' } }]);
    await expect(ensureCompanyProfileRow(db, 'owner', null, columns)).rejects.toThrow('localizar');
    expect(upsert).not.toHaveBeenCalled();
  });
  it('does not report zero if initialization fails', async () => {
    const { db } = mockDb([ok(null)], { data: null, error: { code: '42501' } });
    await expect(ensureCompanyProfileRow(db, 'owner', null, columns)).rejects.toThrow('criar');
  });
});
