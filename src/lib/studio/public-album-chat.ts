export type AlbumChatIntent = 'all' | 'pet' | 'bebe' | 'familia' | 'produto' | 'homem' | 'mulher' | 'natal' | 'price' | 'coming-soon';

export function classifyPublicAlbumRequest(message: string): AlbumChatIntent {
  const value = message.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/\b(preco|precos|valor|custa|quanto|price|cost|precio|cuesta|pagamento|payment|pagar|pix)\b/.test(value)) return 'price';
  if (/\b(branding|criar marca|crear marca|create a brand|agentes?|agents?|crm|influencer|influencers|reels|propostas?|proposals?|propuestas?|assinatura|subscription|suscripcion|contratos?)\b/.test(value)) return 'coming-soon';
  if (/\b(pets?|gatos?|gatas?|cachorr\w*|caes|cao|dogs?|cats?|perros?|mascotas?)\b/.test(value)) return 'pet';
  if (/\b(bebes?|baby|babies|recem.nascido)\b/.test(value)) return 'bebe';
  if (/\b(casal|casais|famil\w*|couples?|parejas?)\b/.test(value)) return 'familia';
  if (/\b(produtos?|products?|productos?|marca|loja)\b/.test(value)) return 'produto';
  if (/\b(homem|homens|masculino|men|man|hombres?)\b/.test(value)) return 'homem';
  if (/\b(mulher|mulheres|feminino|women|woman|mujeres?)\b/.test(value)) return 'mulher';
  if (/\b(natal|natalin\w*|christmas|navidad|naviden\w*)\b/.test(value)) return 'natal';
  return 'all';
}

/** Select distinct published scenes in catalogue order, without initiating generation. */
export function selectQuickAlbumSceneIds(scenes: readonly { id: string }[], max: number): string[] {
  return [...new Set(scenes.map(scene => scene.id))].slice(0, Math.max(0, max));
}
