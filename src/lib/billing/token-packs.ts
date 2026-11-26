export type TokenPack = {
  id: 'pack-1m' | 'pack-2m' | 'pack-5m' | 'pack-10m';
  label: string;
  tokens: number;
  priceBrl: number;
  pricePerMillionBrl: number;
  badge?: string;
};

export const TOKEN_PACKS: TokenPack[] = [
  {
    id: 'pack-1m',
    label: '1 Milhão de Tokens',
    tokens: 1_000_000,
    priceBrl: 130,
    pricePerMillionBrl: 130,
  },
  {
    id: 'pack-2m',
    label: '2 Milhões de Tokens',
    tokens: 2_000_000,
    priceBrl: 240,
    pricePerMillionBrl: 120,
    badge: '-8%',
  },
  {
    id: 'pack-5m',
    label: '5 Milhões de Tokens',
    tokens: 5_000_000,
    priceBrl: 550,
    pricePerMillionBrl: 110,
    badge: 'Mais popular · -15%',
  },
  {
    id: 'pack-10m',
    label: '10 Milhões de Tokens',
    tokens: 10_000_000,
    priceBrl: 990,
    pricePerMillionBrl: 99,
    badge: 'Melhor custo · -24%',
  },
];
