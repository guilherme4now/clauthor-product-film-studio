import type { ComponentType } from 'react';
import {
  IconContactSheet,
  IconDirectorMark,
  IconFrame,
  IconIdentityMark,
  IconPrecisionStar,
  IconUploadTray,
  type StudioIconProps,
} from '@/components/studio/studio-icons';

export const ORDER_HREF = '#criar';

export const GALLERY_CATEGORIES = ['Todos', 'Pets', 'Produtos', 'Profissional', 'Lifestyle', 'Executivo', 'Editorial', 'Luxo', 'Natal'] as const;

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
    id: 'natal-produto-globo-cristal-neve',
    src: '/images/christmas/natal-produto-globo-cristal-neve.jpg',
    title: 'Bola de Cristal na Mão do Papai Noel',
    alt: 'Mão enluvada do Papai Noel segurando uma bola de Natal transparente com neve e o seu produto iluminado no interior diante de cortina vermelha',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-produto-times-square-3d',
    src: '/images/christmas/natal-produto-times-square-3d.jpg',
    title: 'Outdoor 3D Times Square · Papai Noel',
    alt: 'Papai Noel saindo em 3D de um telão gigante na Times Square à noite apresentando o seu produto para a multidão',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 1024,
    height: 571,
  },
  {
    id: 'natal-produto-avenida-paulista-gigante',
    src: '/images/christmas/natal-produto-avenida-paulista-gigante.jpg',
    title: 'Monumento Gigante na Avenida · Papai Noel',
    alt: 'Papai Noel gigante apresentando uma escultura monumental do seu produto em avenida icônica com multidão fotografando',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 956,
    height: 1024,
  },
  {
    id: 'natal-produto-pedestal-dourado-luva',
    src: '/images/christmas/natal-produto-pedestal-dourado-luva.jpg',
    title: 'Pedestal Dourado · Toque do Papai Noel',
    alt: 'Seu produto em destaque sobre pedestal dourado de luxo sendo apresentado pela mão enluvada do Papai Noel com luzes natalinas',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-produto-vela-globo-arvore',
    src: '/images/christmas/natal-produto-vela-globo-arvore.jpg',
    title: 'Mesa Natalina Editorial · Globo de Neve',
    alt: 'Seu produto em mesa de madeira clara ao lado de globo de neve com pinheirinho, ramos nevados e árvore de Natal iluminada ao fundo',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-produto-lareira-aconchego',
    src: '/images/christmas/natal-produto-lareira-aconchego.jpg',
    title: 'Lareira Aconchegante · Editorial de Inverno',
    alt: 'Seu produto em destaque sobre livros vintage diante da lareira acesa com manta vermelha de tricô, chocolate quente e pinhas',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-produto-metro-campanha',
    src: '/images/christmas/natal-produto-metro-campanha.jpg',
    title: 'Estação de Metrô Tomada · Campanha OOH',
    alt: 'Campanha completa em estação de metrô com painéis iluminados e trem envelopado de Natal exibindo o Papai Noel segurando o seu produto',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 1024,
    height: 682,
  },
  {
    id: 'natal-produto-treno-ceu-estrelado',
    src: '/images/christmas/natal-produto-treno-ceu-estrelado.jpg',
    title: 'Trenó do Papai Noel · Entrega Mágica',
    alt: 'Papai Noel acenando no trenó iluminado sob a lua cheia levando o seu produto em destaque sobre uma vila nevada',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-produto-shopping-paparazzi',
    src: '/images/christmas/natal-produto-shopping-paparazzi.jpg',
    title: 'Desfile no Shopping · Papai Noel & Fotógrafos',
    alt: 'Papai Noel caminhando em shopping decorado de Natal cercado por fotógrafos e público exibindo o seu produto e banners da sua marca',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 1024,
    height: 935,
  },
  {
    id: 'natal-produto-rua-paparazzi-closeup',
    src: '/images/christmas/natal-produto-rua-paparazzi-closeup.jpg',
    title: 'Paparazzi na Avenida · Close do Produto',
    alt: 'Close cinematográfico do Papai Noel sorrindo na avenida cercado por fotógrafos com flashes enquanto apresenta o seu produto em destaque',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 682,
    height: 1024,
  },
  {
    id: 'natal-produto-bastidores-estudio-foto',
    src: '/images/christmas/natal-produto-bastidores-estudio-foto.jpg',
    title: 'Bastidores de Estúdio · Campanha Comercial',
    alt: 'Bastidores de gravação em estúdio fotográfico com câmera DSLR no tripé, softboxes e Papai Noel apresentando o seu produto',
    categories: ['Produtos', 'Natal', 'Profissional'],
    width: 1024,
    height: 819,
  },
  {
    id: 'natal-produto-selfie-renas-cyber',
    src: '/images/christmas/natal-produto-selfie-renas-cyber.jpg',
    title: 'Selfie com as Renas · Cidade Neon de Natal',
    alt: 'Selfie vibrante do Papai Noel rindo ao lado de renas iluminadas em cidade neon futurista segurando o seu produto em primeiro plano',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 575,
    height: 1024,
  },
  {
    id: 'natal-produto-entrevista-rua-noite',
    src: '/images/christmas/natal-produto-entrevista-rua-noite.jpg',
    title: 'Entrevista de Rua · Gravação de Natal',
    alt: 'Papai Noel sendo gravado em rua iluminada de Natal com celular no gimbal e microfone enquanto aponta entusiasmado para o seu produto',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 1024,
    height: 935,
  },
  {
    id: 'natal-produto-live-shop-natal',
    src: '/images/christmas/natal-produto-live-shop-natal.jpg',
    title: 'Live Shop do Papai Noel · Venda ao Vivo',
    alt: 'Papai Noel fazendo transmissão ao vivo com ring light, árvore iluminada e interface de live shop apresentando o seu produto',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 1024,
    height: 935,
  },
  {
    id: 'natal-produto-closeup-presente-marca',
    src: '/images/christmas/natal-produto-closeup-presente-marca.jpg',
    title: 'Retrato Clássico · Papai Noel & Presente',
    alt: 'Retrato acolhedor do Papai Noel sorrindo diante da árvore iluminada segurando o seu produto e uma caixa de presente vermelha com laço dourado',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 853,
    height: 1024,
  },
  {
    id: 'papai-noel-saco',
    src: '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.webp',
    title: 'Papai Noel espiando o saco de presentes',
    alt: 'Retrato natalino com sorriso caloroso, olhando por dentro de um saco de veludo vermelho cheio de presentes',
    categories: ['Natal', 'Luxo'],
    width: 1025,
    height: 1121,
  },
  {
    id: 'rena-editorial',
    src: '/images/gallery/a775fcb4-7a77-4015-9d31-31bc5e0532d6.webp',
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
    src: '/images/gallery/Embalagem_Funko_Casal_Natalino.webp',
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
  icon: ComponentType<StudioIconProps>;
};

export const STUDIO_STEPS: StudioStep[] = [
  {
    id: 'envie',
    title: 'Envie sua referência',
    description:
      'Coloque seu produto, seu gato, seu cachorro ou um retrato — basta uma foto nítida como ponto de partida.',
    icon: IconUploadTray,
  },
  {
    id: 'agentes',
    title: 'Direção criativa em ação',
    description:
      'Diretor criativo, fotógrafo de estúdio e analista de marketing planejam luz, cenário e enquadramento.',
    icon: IconDirectorMark,
  },
  {
    id: 'criacao',
    title: 'Produção em alta definição',
    description:
      'Cada cena é produzida preservando rótulo, textura, rosto ou pelagem original com acabamento editorial.',
    icon: IconPrecisionStar,
  },
  {
    id: 'receba',
    title: 'Álbum pronto para publicar',
    description: 'Baixe suas imagens em alta resolução prontas para anúncios, catálogo, Reels, Stories e Feed.',
    icon: IconContactSheet,
  },
];

export const IDENTITY_POINTS = [
  'Preservação fiel de rótulos e embalagens',
  'Traços faciais e proporções reais',
  'Pelagem, cores e expressão do seu pet',
  'Iluminação e sombras coerentes com a cena',
  'Acabamento editorial sem aspecto artificial',
  'Pronto para redes sociais e campanhas',
];

export const AGENT_ROSTER = [
  { name: 'Diretor Criativo', role: 'Define conceito, paleta e direção visual' },
  { name: 'Fotógrafo de Estúdio', role: 'Controla luz, lente e enquadramento' },
  { name: 'Analista de Marketing', role: 'Alinha estética com conversão e público' },
  { name: 'Editor Visual', role: 'Refina textura, fidelidade e acabamento final' },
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
      'Para começar, basta uma fotografia nítida, de frente e com boa iluminação. Quanto mais clara a referência, maior a fidelidade do resultado.',
  },
  {
    id: 'agentes',
    question: 'Como o time cria meu álbum?',
    answer:
      'Ao receber sua foto, um time coordenado entra em ação: direção criativa define o conceito, fotografia compõe luz e cenário, marketing alinha a mensagem e a edição refina cada detalhe.',
  },
  {
    id: 'tokens',
    question: 'Como funcionam os tokens?',
    answer:
      'Cada plano tem um limite mensal de tokens. Quanto mais cenários e estilos você quiser no seu álbum, mais tokens são consumidos. O plano Essencial oferece 5.000 tokens, o Premium 15.000 e o Exclusivo 40.000 por mês.',
  },
  {
    id: 'parecer-comigo',
    question: 'As imagens realmente vão preservar meu produto ou pet?',
    answer:
      'Sim. A fotografia original é mantida como referência obrigatória em cada cena para preservar rótulo, formato, traços faciais ou pelagem.',
  },
  {
    id: 'rosto-preservado',
    question: 'Meu rosto ou marca serão preservados?',
    answer:
      'Sua fotografia original guia toda a criação. Trabalhamos para manter cada detalhe reconhecível e fiel.',
  },
  {
    id: 'estilos',
    question: 'Posso escolher os cenários e álbuns?',
    answer:
      'Sim. Você pode escolher entre álbuns prontos como Pets, Natal, Editorial e Campanhas de Produto, ou pedir um estilo sob medida no chat.',
  },
  {
    id: 'prazo',
    question: 'Quanto tempo demora a entrega?',
    answer:
      'As imagens são produzidas em minutos dentro da plataforma, conforme a quantidade de cenários escolhida.',
  },
  {
    id: 'recebimento',
    question: 'Como recebo meu álbum?',
    answer: 'Seu álbum fica disponível digitalmente em alta resolução, pronto para baixar e publicar.',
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
      'Sim. Você pode pedir ajustes de enquadramento, luz ou texto diretamente no chat antes de baixar a versão final.',
  },
];

export const TRUST_ITEMS: { label: string; icon: ComponentType<StudioIconProps> }[] = [
  { label: 'Direção criativa', icon: IconFrame },
  { label: 'Álbum completo', icon: IconContactSheet },
  { label: 'Identidade preservada', icon: IconIdentityMark },
];
