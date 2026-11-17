import type { LucideIcon } from 'lucide-react';
import { Gift, ImageIcon, Sparkles, Upload, Bot, Album } from 'lucide-react';

export const ORDER_HREF = '#pacotes';

export const GALLERY_CATEGORIES = ['Todos', 'Produtos', 'Profissional', 'Lifestyle', 'Executivo', 'Editorial', 'Luxo', 'Natal'] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];

export type GalleryItem = {
  id: string;
  src: string;
  title: string;
  alt: string;
  categories: Exclude<GalleryCategory, 'Todos'>[];
  width: number;
  height: number;
};

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'serum-cana-de-acucar',
    src: '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp',
    title: 'Seu produto em uma campanha de Natal',
    alt: 'Frasco de sérum com o rótulo "Sua marca aqui" pendurado em uma bengala doce com neve',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 1161,
    height: 1354,
  },
  {
    id: 'coca-cola-bandeja',
    src: '/__l5e/assets-v1/53b6faa3-93de-402e-9826-cdaf0cb8783e/coca_cola_bandeja.webp',
    title: 'Produto em cena publicitária',
    alt: 'Lata de Coca-Cola com gorro de Natal servida em uma bandeja diante de uma árvore iluminada',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 1610,
    height: 1920,
  },
  {
    id: 'creme-rooftop-neve',
    src: '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp',
    title: 'Produto em uma história cinematográfica',
    alt: 'Papai Noel empurrando um tubo gigante de creme cor-de-rosa em um telhado nevado',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 1676,
    height: 1920,
  },
  {
    id: 'hidratante-cachecol',
    src: '/__l5e/assets-v1/b3dae61c-f6ce-403b-9918-c35affb0480f/hidratante_gorro_cachecol.webp',
    title: 'Produto com direção visual',
    alt: 'Tubo de hidratante facial com gorro e cachecol de tricô em um cenário natalino lilás',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 1177,
    height: 1337,
  },
  {
    id: 'papai-noel-painel-relogio',
    src: '/__l5e/assets-v1/94fb229e-42f3-4e13-a5bd-eb66c883da5c/papai_noel_painel_relogio.webp',
    title: 'Produto em campanha de impacto',
    alt: 'Papai Noel saindo de um painel digital para entregar um relógio esportivo na rua',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 1578,
    height: 1920,
  },
  {
    id: 'skincare-luva-papai-noel',
    src: '/__l5e/assets-v1/06182ccb-db5f-42bb-b74c-06bad44f2d7e/skincare_luva_papai_noel.webp',
    title: 'Produto nas mãos do Papai Noel',
    alt: 'Luva do Papai Noel segurando um tubo de skincare azul com o rótulo "Sua marca aqui" entre árvores de Natal',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 1177,
    height: 1336,
  },
  {
    id: 'lata-enfeite-natal',
    src: '/__l5e/assets-v1/5ceeda20-1058-46ee-987a-2d8753a56200/lata_enfeite_natal.webp',
    title: 'Produto como enfeite de Natal',
    alt: 'Lata vermelha com o rótulo "Sua marca aqui" dentro de uma bola de vidro pendurada na árvore de Natal',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 1137,
    height: 1383,
  },
  {
    id: 'lata-bandeja-prateada',
    src: '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp',
    title: 'Sua marca na campanha de Natal',
    alt: 'Lata vermelha com gorro de Natal e o rótulo "Sua marca aqui" servida em uma bandeja prateada',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 1149,
    height: 1369,
  },
  {
    id: 'papai-noel-saco',
    src: '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.png',
    title: 'Papai Noel espiando o saco de presentes',
    alt: 'Retrato natalino com sorriso caloroso, olhando por dentro de um saco de veludo vermelho cheio de presentes',
    categories: ['Natal', 'Luxo'],
    width: 1025,
    height: 1121,
  },
  {
    id: 'rena-editorial',
    src: '/images/gallery/a775fcb4-7a77-4015-9d31-31bc5e0532d6.png',
    title: 'Editorial com rena',
    alt: 'Retrato de corpo inteiro em fundo vermelho intenso ao lado de uma rena com cachecol natalino',
    categories: ['Editorial', 'Natal'],
    width: 875,
    height: 1312,
  },
  {
    id: 'confronto-natalino',
    src: '/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp',
    title: 'Confronto natalino na floresta nevada',
    alt: 'Cena cinematográfica em floresta nevada com luzes de Natal e contraste dramático entre dois personagens',
    categories: ['Natal', 'Editorial'],
    width: 1035,
    height: 1110,
  },
  {
    id: 'funko-casal',
    src: '/images/gallery/Embalagem_Funko_Casal_Natalino.png',
    title: 'Casal natalino em embalagem colecionável',
    alt: 'Duas figuras colecionáveis personalizadas dentro de caixa temática de Natal',
    categories: ['Natal', 'Lifestyle'],
    width: 1025,
    height: 1121,
  },
];

export type PricingTier = {
  id: string;
  name: string;
  tagline: string;
  features: string[];
  highlighted: boolean;
  price: string;
  tokenLimit: string;
};

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'essencial',
    name: 'Álbum Essencial',
    tagline: 'Um primeiro álbum com seus agentes de IA.',
    features: [
      'Time de agentes cria seu álbum',
      'Até 3 cenários diferentes',
      '5.000 tokens por mês',
      'Preservação da identidade como prioridade',
      'Entrega digital',
    ],
    highlighted: false,
    price: 'R$ 49/mês',
    tokenLimit: '5.000 tokens',
  },
  {
    id: 'premium',
    name: 'Álbum Premium',
    tagline: 'O mais escolhido. Mais imagens, mais cenários.',
    features: [
      'Mais agentes trabalhando no álbum',
      'Até 10 cenários diferentes',
      '15.000 tokens por mês',
      'Estilos profissionais e lifestyle',
      'Direção visual personalizada',
    ],
    highlighted: true,
    price: 'R$ 78/mês',
    tokenLimit: '15.000 tokens',
  },
  {
    id: 'exclusivo',
    name: 'Álbum Exclusivo',
    tagline: 'A experiência completa com todos os agentes.',
    features: [
      'Álbum completo com todos os agentes',
      'Cenários ilimitados',
      '40.000 tokens por mês',
      'Direção visual sob medida',
      'Experiência prioritária',
    ],
    highlighted: false,
    price: 'R$ 189/mês',
    tokenLimit: '40.000 tokens',
  },
];

export type StudioStep = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

export const STUDIO_STEPS: StudioStep[] = [
  {
    id: 'envie',
    title: 'Envie sua referência',
    description:
      'Coloque seu produto, seu filho, seu cachorro ou qualquer ideia que queira transformar em uma imagem incrível.',
    icon: Upload,
  },
  {
    id: 'agentes',
    title: 'Os agentes entram em ação',
    description:
      'Um time de agentes de inteligência artificial analisa sua foto e começa a produzir seu álbum, cada um cuidando de um estilo diferente.',
    icon: Bot,
  },
  {
    id: 'criacao',
    title: 'Seu álbum ganha vida',
    description:
      'Os agentes criam múltiplas imagens em diferentes cenários, estilos e composições, montando um álbum completo e exclusivo.',
    icon: Sparkles,
  },
  {
    id: 'receba',
    title: 'Receba seu álbum',
    description: 'Seu álbum de imagens personalizadas é entregue digitalmente, pronto para usar onde quiser.',
    icon: Album,
  },
];

export const IDENTITY_POINTS = [
  'Preservação dos traços faciais',
  'Formato original do rosto',
  'Características físicas',
  'Tom de pele',
  'Cabelo e demais particularidades',
  'Proporções corporais e características individuais',
];

export const AGENT_ROSTER = [
  { name: 'Diretor de Arte', role: 'Define o conceito visual do álbum' },
  { name: 'Fotógrafo de Estúdio', role: 'Cria retratos profissionais' },
  { name: 'Estilista Visual', role: 'Monta looks e cenários' },
  { name: 'Editor de Imagem', role: 'Refina cada foto do álbum' },
];

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'quantas-fotos',
    question: 'Preciso enviar quantas fotos?',
    answer:
      'Para começar, basta uma fotografia sua, de frente, com o rosto bem visível e boa iluminação. As orientações completas aparecerão no formulário de pedido.',
  },
  {
    id: 'agentes',
    question: 'Como os agentes criam meu álbum?',
    answer:
      'Ao receber sua foto, um time de agentes de inteligência artificial entra em ação. Cada agente cuida de uma parte: um define o conceito, outro cria os retratos, outro monta os cenários. Juntos, eles produzem um álbum completo com múltiplas imagens em diferentes estilos.',
  },
  {
    id: 'tokens',
    question: 'Como funcionam os tokens?',
    answer:
      'Cada plano tem um limite mensal de tokens. Quanto mais cenários e estilos você quiser no seu álbum, mais tokens os agentes consomem para criar as imagens. O plano Essencial oferece 5.000 tokens, o Premium 15.000 e o Exclusivo 40.000 por mês. Os tokens renovam a cada ciclo da assinatura.',
  },
  {
    id: 'parecer-comigo',
    question: 'As imagens realmente vão parecer comigo?',
    answer:
      'O objetivo é que cada imagem seja reconhecível como você. O processo é conduzido para preservar ao máximo sua identidade.',
  },
  {
    id: 'rosto-preservado',
    question: 'Meu rosto será preservado?',
    answer:
      'Sua fotografia original é usada como referência de identidade durante toda a criação. Trabalhamos para manter seus traços fiéis.',
  },
  {
    id: 'estilos',
    question: 'Posso escolher os estilos das imagens?',
    answer:
      'Os estilos disponíveis dependem do álbum escolhido. As opções serão apresentadas antes da confirmação do pedido.',
  },
  {
    id: 'prazo',
    question: 'Quanto tempo demora a entrega?',
    answer:
      'O prazo será informado para cada álbum antes da compra, de acordo com a quantidade de imagens e o nível de direção visual.',
  },
  {
    id: 'recebimento',
    question: 'Como recebo meu álbum?',
    answer: 'Seu álbum é entregue digitalmente, com todas as imagens prontas para baixar e usar.',
  },
  {
    id: 'seguranca',
    question: 'Minhas fotos são mantidas em segurança?',
    answer:
      'Suas fotos são armazenadas de forma privada e usadas apenas para produzir o seu álbum. Consulte a Política de Privacidade para conhecer os detalhes.',
  },
  {
    id: 'ajustes',
    question: 'Posso solicitar ajustes em alguma imagem?',
    answer:
      'Sim. Se algo não ficar como esperado, poderá solicitar ajustes. As regras de cada álbum serão apresentadas nos termos de contratação.',
  },
];

export const TRUST_ITEMS: { label: string; icon: LucideIcon }[] = [
  { label: 'Agentes de IA', icon: Bot },
  { label: 'Álbum completo', icon: Album },
  { label: 'Identidade preservada', icon: ImageIcon },
];
