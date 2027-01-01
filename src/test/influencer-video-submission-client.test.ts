import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FunctionsHttpError } from '@supabase/supabase-js';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/backend/invoke', () => ({ invokeFunction: invoke }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
import { generateVideo } from '@/lib/influencer-campaign';

const reject = (status: number, body: object) => invoke.mockResolvedValue({
  data: null, error: new FunctionsHttpError(new Response(JSON.stringify(body), { status })),
});

beforeEach(() => vi.resetAllMocks());
describe('UGC submission confirmation', () => {
  it('preserves the exact server job id even when submission reports a provider error', async () => {
    reject(502, { generationId: 'already-reserved', status: 'failed', error: 'Provider rejected' });
    await expect(generateVideo('campaign', 8)).resolves.toEqual({ generationId: 'already-reserved' });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('does not mark a duplicate pending job or server timeout as a safe retry', async () => {
    reject(409, { code: 'ACTIVE_VIDEO_GENERATION', noCharge: true, error: 'Já existe pedido' });
    await expect(generateVideo('campaign', 8)).rejects.toMatchObject({ definiteNoCharge: false });
    reject(500, { error: 'Sem confirmação' });
    await expect(generateVideo('campaign', 8)).rejects.toMatchObject({ definiteNoCharge: false });
  });
  it('distinguishes confirmed lack of charge from an ambiguous response', async () => {
    reject(402, { error: 'Saldo insuficiente' });
    await expect(generateVideo('campaign', 8)).rejects.toMatchObject({ definiteNoCharge: true });
    reject(400, { code: 'PRODUCT_IMAGE', noCharge: true, error: 'Corrigir a foto' });
    await expect(generateVideo('campaign', 8)).rejects.toMatchObject({ referenceProblem: { code: 'PRODUCT_IMAGE' } });
  });
});
