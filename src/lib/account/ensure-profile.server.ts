import type { AnyClient } from '@/lib/backend/clients.server';

/**
 * Owner-scoped, insert-only profile initialization shared by login and billing.
 * A missing row is not a zero balance: a database error must never trigger a write.
 */
export async function ensureCompanyProfileRow(
  admin: AnyClient,
  userId: string,
  email: string | null,
  selectCols: string,
  fullName?: string,
) {
  const read = () => admin.from('company_profiles').select(selectCols).eq('id', userId).maybeSingle();
  const existing = await read();
  if (existing.error) {
    console.error('[profile] read failed', existing.error.code);
    throw new Error('Não foi possível localizar seu cadastro.');
  }
  if (existing.data) return existing.data;

  const fallbackName = fullName?.trim() || email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
  // Ignore conflicts: another request may have created the profile and credited it.
  const created = await admin.from('company_profiles').upsert({
    id: userId,
    full_name: fallbackName,
    company_name: fallbackName || 'Meu Espaço Clauthor',
    company_segment: 'Outro',
    company_size: 'Só eu',
    onboarding_completed: true,
    tokens_limit: 0,
  }, { onConflict: 'id', ignoreDuplicates: true }).select(selectCols).maybeSingle();
  if (created.error) {
    console.error('[profile] insert failed', created.error.code);
    throw new Error('Não foi possível criar seu cadastro.');
  }
  if (created.data) return created.data;

  const concurrent = await read();
  if (concurrent.error || !concurrent.data) {
    console.error('[profile] concurrent read failed', concurrent.error?.code ?? 'missing_row');
    throw new Error('Não foi possível sincronizar seu cadastro.');
  }
  return concurrent.data;
}
