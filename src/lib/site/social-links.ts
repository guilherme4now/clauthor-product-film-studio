export const SOCIAL_NETWORKS = [
  { key: 'instagram', label: 'Instagram', host: 'instagram.com' },
  { key: 'linkedin', label: 'LinkedIn', host: 'linkedin.com' },
  { key: 'youtube', label: 'YouTube', host: 'youtube.com' },
  { key: 'facebook', label: 'Facebook', host: 'facebook.com' },
  { key: 'tiktok', label: 'TikTok', host: 'tiktok.com' },
] as const;

export type SocialNetwork = typeof SOCIAL_NETWORKS[number]['key'];
export type SocialLinks = Record<SocialNetwork, string>;
export const EMPTY_SOCIAL_LINKS: SocialLinks = {
  instagram: '', linkedin: '', youtube: '', facebook: '', tiktok: '',
};

export function normalizeSocialLink(network: SocialNetwork, input: string): string {
  const value = input.trim();
  if (!value) return '';
  const target = SOCIAL_NETWORKS.find(item => item.key === network)!;
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(`Informe um link HTTPS válido de ${target.label}.`); }
  const host = url.hostname.toLowerCase();
  const validHost = host === target.host || host.endsWith('.' + target.host)
    || (network === 'youtube' && host === 'youtu.be');
  if (url.protocol !== 'https:' || !validHost || url.username || url.password || url.port || !url.pathname.replace(/\//g, '')) {
    throw new Error(`Informe o link do perfil ou canal de ${target.label}, não a página inicial.`);
  }
  return url.href;
}
export function normalizeSocialLinks(input: Partial<SocialLinks>): SocialLinks {
  const result = { ...EMPTY_SOCIAL_LINKS };
  for (const { key } of SOCIAL_NETWORKS) result[key] = normalizeSocialLink(key, input[key] ?? '');
  return result;
}
