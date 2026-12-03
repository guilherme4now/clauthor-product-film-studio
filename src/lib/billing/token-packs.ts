export type TokenPack = {
  id: 'pack-1m' | 'pack-2m' | 'pack-5m' | 'pack-10m';
  label: string;
  tokens: number;
  approxPhotos: number;
  priceBrl: number;
  pricePerMillionBrl: number;
  badge?: string;
};

export const TOKEN_PACKS: TokenPack[] = [
  {
    id: 'pack-1m',
    label: '1 Milhão de Tokens',
    tokens: 1_000_000,
    approxPhotos: 20,
    priceBrl: 69,
    pricePerMillionBrl: 69,
  },
  {
    id: 'pack-2m',
    label: '2 Milhões de Tokens',
    tokens: 2_000_000,
    approxPhotos: 40,
    priceBrl: 119,
    pricePerMillionBrl: 60,
    badge: '-14%',
  },
  {
    id: 'pack-5m',
    label: '5 Milhões de Tokens',
    tokens: 5_000_000,
    approxPhotos: 100,
    priceBrl: 249,
    pricePerMillionBrl: 50,
    badge: 'Mais popular · -28%',
  },
  {
    id: 'pack-10m',
    label: '10 Milhões de Tokens',
    tokens: 10_000_000,
    approxPhotos: 200,
    priceBrl: 449,
    pricePerMillionBrl: 45,
    badge: 'Melhor custo · -35%',
  },
];

export type VideoCreditPack = {
  id: 'credits-5' | 'credits-15' | 'credits-30' | 'credits-60';
  label: string;
  credits: number;
  approxAlbumVideos: number;
  approxInfluencerVideos: number;
  priceBrl: number;
  pricePerCreditBrl: string;
  badge?: string;
};

export const VIDEO_CREDIT_PACKS: VideoCreditPack[] = [
  {
    id: 'credits-5',
    label: '5 Créditos de Vídeo',
    credits: 5,
    approxAlbumVideos: 2,
    approxInfluencerVideos: 1,
    priceBrl: 59,
    pricePerCreditBrl: '11,80',
  },
  {
    id: 'credits-15',
    label: '15 Créditos de Vídeo',
    credits: 15,
    approxAlbumVideos: 7,
    approxInfluencerVideos: 5,
    priceBrl: 149,
    pricePerCreditBrl: '9,93',
    badge: '-16%',
  },
  {
    id: 'credits-30',
    label: '30 Créditos de Vídeo',
    credits: 30,
    approxAlbumVideos: 15,
    approxInfluencerVideos: 10,
    priceBrl: 269,
    pricePerCreditBrl: '8,97',
    badge: 'Mais popular · -24%',
  },
  {
    id: 'credits-60',
    label: '60 Créditos de Vídeo',
    credits: 60,
    approxAlbumVideos: 30,
    approxInfluencerVideos: 20,
    priceBrl: 479,
    pricePerCreditBrl: '7,98',
    badge: 'Melhor custo · -32%',
  },
];
