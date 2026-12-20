import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { getRemainingPhotos } from './credits';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
// Refuse all legacy JWT keys for this preview: service-role keys must never reach mobile.
export function isAccountConfigured() {
  return Boolean(url?.startsWith('https://') && key?.startsWith('sb_publishable_'));
}
export const accountClient = isAccountConfigured() && url && key
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  : null;

export async function readMyPhotos(): Promise<number | null> {
  if (!accountClient) throw new Error('Backend de teste não configurado.');
  const { data: auth, error: authError } = await accountClient.auth.getUser();
  if (authError || !auth.user) throw new Error('Entre novamente para atualizar seu saldo.');
  const { data, error } = await accountClient.from('company_profiles')
    .select('tokens_limit,tokens_used,tokens_reserved').eq('id', auth.user.id).maybeSingle();
  if (error || !data) throw new Error('Não foi possível consultar o saldo.');
  return getRemainingPhotos(data);
}
