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
    id: 'natal-produto-painel-europa-3d',
    src: '/images/christmas/natal-produto-painel-europa-3d.jpg',
    title: 'Painel 3D Europeu · Papai Noel na Fachada',
    alt: 'Papai Noel saindo em 3D de um telão gigante na fachada clássica europeia sob neve entregando o seu produto em primeiro plano',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 819,
    height: 1024,
  },
  {
    id: 'natal-produto-telhado-gigante-neve',
    src: '/images/christmas/natal-produto-telhado-gigante-neve.jpg',
    title: 'Produto Gigante no Telhado Nevado',
    alt: 'Papai Noel erguendo uma versão gigante do seu produto sobre um telhado coberto de neve sob o céu noturno estrelado',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 892,
    height: 1024,
  },
  {
    id: 'natal-produto-bengala-serum',
    src: '/images/christmas/natal-produto-bengala-serum.jpg',
    title: 'Enfeite na Bengala Doce · Neve',
    alt: 'Seu produto pendurado por laço de cetim preto em uma bengala doce natalina com neve sobre fundo verde esmeralda',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 878,
    height: 1024,
  },
  {
    id: 'natal-produto-gorro-cachecol-neve',
    src: '/images/christmas/natal-produto-gorro-cachecol-neve.jpg',
    title: 'Gorro e Cachecol de Tricô · Cenário Lilás',
    alt: 'Seu produto vestindo gorro e cachecol de tricô laranja na neve com árvore de Natal iluminada e trenzinho em clima pastel',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 901,
    height: 1024,
  },
  {
    id: 'natal-produto-luva-vermelha-neve',
    src: '/images/christmas/natal-produto-luva-vermelha-neve.jpg',
    title: 'Luva de Veludo do Papai Noel · Neve',
    alt: 'Mão do Papai Noel com luva vermelha de veludo segurando o seu produto sobre saco de presentes nevado entre pinheiros iluminados',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 902,
    height: 1024,
  },
  {
    id: 'natal-produto-bola-arvore-lata',
    src: '/images/christmas/natal-produto-bola-arvore-lata.jpg',
    title: 'Produto na Bola de Vidro da Árvore',
    alt: 'Seu produto dentro de uma bola de vidro transparente pendurada nos galhos da árvore de Natal com luzes douradas em bokeh',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 841,
    height: 1024,
  },
  {
    id: 'natal-produto-bandeja-prateada-gorro',
    src: '/images/christmas/natal-produto-bandeja-prateada-gorro.jpg',
    title: 'Bandeja Prateada com Gorro de Natal',
    alt: 'Seu produto usando gorro de Papai Noel servido em bandeja prateada pela mão enluvada diante da árvore iluminada',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 859,
    height: 1024,
  },
  {
    id: 'natal-produto-arvore-desejos-luxo',
    src: '/images/christmas/natal-produto-arvore-desejos-luxo.jpg',
    title: 'Árvore de Natal de Produtos · Fundo Esmeralda',
    alt: 'Escultura flutuante em formato de árvore de Natal envolta em laço de cetim vermelho, luzes douradas e estrela no topo destacando o seu produto',
    categories: ['Produtos', 'Natal', 'Luxo'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-produto-luzinhas-pisca-pisca',
    src: '/images/christmas/natal-produto-luzinhas-pisca-pisca.jpg',
    title: 'Envolto em Luzinhas de Natal · Estúdio Vermelho',
    alt: 'Seu produto flutuando no centro envolto em pisca-pisca natalino colorido sobre fundo vermelho intenso com galhos de pinheiro e bolas',
    categories: ['Produtos', 'Natal', 'Editorial'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-produto-treno-mini-cafe',
    src: '/images/christmas/natal-produto-treno-mini-cafe.jpg',
    title: 'Mini Trenó de Madeira na Neve · Vitrine Natalina',
    alt: 'Seu produto em destaque sobre mini trenó natalino verde e dourado na neve com sino de latão, presentes kraft, canela e vitrine iluminada ao fundo',
    categories: ['Produtos', 'Natal', 'Lifestyle'],
    width: 764,
    height: 1024,
  },
  {
    id: 'natal-familia-colo-papai-noel',
    src: '/images/christmas/natal-familia-colo-papai-noel.jpg',
    title: 'No Colo do Papai Noel · Poltrona Clássica',
    alt: 'Retrato acolhedor sentado no colo do Papai Noel sorridente em poltrona clássica diante da árvore iluminada e lareira',
    categories: ['Natal', 'Lifestyle'],
    width: 818,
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
  annualPrice: string;
  tokenLimit: string;
  videoCredits: string;
};

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'essencial',
    name: 'Essencial',
    tagline: 'Para lançar sua primeira campanha com fotos de estúdio e 1 vídeo animado incluído.',
    features: [
      'Até 20 fotos de álbum em alta definição (1M tokens)',
      '1 vídeo animado em HD incluído (3 créditos de vídeo)',
      'Acesso completo ao Álbum de Natal (15 cenas) e Pets (9 cenas)',
      'Download individual e pacote completo em .ZIP',
      'Recarregue créditos extras de vídeo quando quiser',
    ],
    highlighted: false,
    price: 'R$ 97/mês',
    annualPrice: 'R$ 78/mês no anual',
    tokenLimit: '1.000.000 tokens (até 20 fotos)',
    videoCredits: '3 créditos de vídeo (1 vídeo animado incluído)',
  },
  {
    id: 'profissional',
    name: 'Profissional',
    tagline: 'O mais escolhido por marcas e lojistas para rodar múltiplas campanhas com foto e vídeo.',
    features: [
      'Até 60 fotos de álbum por ciclo (3M tokens)',
      'Até 4 vídeos animados incluídos (9 créditos de vídeo)',
      'Ideal para 3 a 4 produtos com campanha completa de Natal',
      'Reels 9:16, Stories, Feed 4:5 e Quadrado 1:1',
      'Todos os times de IA + recarga instantânea via Stripe',
    ],
    highlighted: true,
    price: 'R$ 197/mês',
    annualPrice: 'R$ 157/mês no anual',
    tokenLimit: '3.000.000 tokens (até 60 fotos)',
    videoCredits: '9 créditos de vídeo (até 4 vídeos animados)',
  },
  {
    id: 'agencia',
    name: 'Agência',
    tagline: 'Para agências, e-commerces e operações com alto volume de produtos, fotos e vídeos.',
    features: [
      'Até 200 fotos de álbum por ciclo (10M tokens)',
      'Até 12 vídeos animados incluídos (25 créditos de vídeo)',
      'Produção em escala para catálogos e múltiplos clientes',
      'Estúdio completo: Álbuns, Reels Dualidade e Influencer IA',
      'Prioridade máxima na geração e suporte dedicado',
    ],
    highlighted: false,
    price: 'R$ 497/mês',
    annualPrice: 'R$ 397/mês no anual',
    tokenLimit: '10.000.000 tokens (até 200 fotos)',
    videoCredits: '25 créditos de vídeo (até 12 vídeos animados)',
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
    question: 'Qual a diferença entre Tokens e Créditos de Vídeo?',
    answer:
      'Tokens são usados para gerar fotos de álbum (50 mil tokens por foto), textos, roteiros e conversas com os agentes. Já Créditos de Vídeo são exclusivos para criar vídeos animados a partir das fotos do seu álbum (2 créditos por vídeo de 6s em HD) ou vídeos com Influencer IA (3 créditos por vídeo de 8s). Todo plano já inclui os dois, e você pode recarregar créditos extras de vídeo quando quiser.',
  },
  {
    id: 'video-album',
    question: 'Posso transformar uma foto do meu álbum em vídeo animado?',
    answer:
      'Sim! Depois de gerar seu álbum, basta escolher qualquer foto no palco e clicar em "Animar em vídeo". Em instantes, a IA cria um vídeo animado em HD pronto para Reels, Stories e anúncios (2 créditos de vídeo por animação).',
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
