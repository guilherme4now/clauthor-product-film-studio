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

export type VideoCreditPack = {
  id: 'credits-5' | 'credits-15' | 'credits-30' | 'credits-60';
  label: string;
  credits: number;
  priceBrl: number;
  pricePerCreditBrl: string;
  badge?: string;
};

export const VIDEO_CREDIT_PACKS: VideoCreditPack[] = [
  {
    id: 'credits-5',
    label: '5 Créditos de Vídeo',
    credits: 5,
    priceBrl: 49,
    pricePerCreditBrl: '9,80',
  },
  {
    id: 'credits-15',
    label: '15 Créditos de Vídeo',
    credits: 15,
    priceBrl: 129,
    pricePerCreditBrl: '8,60',
    badge: '-12%',
  },
  {
    id: 'credits-30',
    label: '30 Créditos de Vídeo',
    credits: 30,
    priceBrl: 229,
    pricePerCreditBrl: '7,63',
    badge: 'Mais popular · -22%',
  },
  {
    id: 'credits-60',
    label: '60 Créditos de Vídeo',
    credits: 60,
    priceBrl: 399,
    pricePerCreditBrl: '6,65',
    badge: 'Melhor custo · -32%',
  },
];
