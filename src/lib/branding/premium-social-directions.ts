/** Original Clauthor campaign directions. No imported logo, text, price or contact information. */
import { PREMIUM_SOCIAL_NEW_BATCH } from './premium-social-new-batch';
import { detectSegmentFromFilenameOrText, findExactBrandingSegment, type BrandingSegmentId } from './segment-intelligence';

export type PremiumPostConcept = { title: string; support: string; scene: string };
export type PremiumSocialBoard = {
  key: string; segment: BrandingSegmentId; title: string; cols: number; rows: number;
  referenceCount: number; tiles: readonly number[]; background: string; accent: string; foreground: string;
  font: string; direction: string; posts: readonly PremiumPostConcept[];
};
export const PREMIUM_SOCIAL_BOARDS: readonly PremiumSocialBoard[] = [
  {
    "key": "legal",
    "segment": "advocacia",
    "title": "Patrimônio & Direito",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#101e2c",
    "accent": "#d4bb86",
    "foreground": "#f2e8d6",
    "font": "Serif editorial de alto contraste + sans limpa, destaque latão",
    "direction": "Escritório jurídico, metáforas patrimoniais em miniatura 3D, azul petróleo e latão, contraste editorial; serif editorial de alto contraste com termos em dourado, microtipografia sans, composição sóbria, grandes títulos em 2–4 linhas, alternar alinhamento. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Imóvel no patrimônio pessoal?",
        "support": "Avalie documentos, riscos e alternativas antes de decidir.",
        "scene": "miniatura de edifício nas mãos de profissional de terno"
      },
      {
        "title": "Inventário extrajudicial",
        "support": "Entenda os requisitos, documentos e alternativas aplicáveis ao seu caso.",
        "scene": "ampulheta de latão e documentos jurídicos"
      },
      {
        "title": "Importação e exportação",
        "support": "Além da logística, contratos e documentação merecem atenção.",
        "scene": "navio porta-contêineres visto de cima no oceano"
      },
      {
        "title": "Dívidas no inventário",
        "support": "Identifique bens, obrigações e documentos antes de tomar decisões.",
        "scene": "maquete de casa, papéis e moedas"
      },
      {
        "title": "Operação portuária travada?",
        "support": "Revise responsabilidades, prazos e condições contratuais.",
        "scene": "navio em caixa de vidro iluminada em azul"
      },
      {
        "title": "Governança corporativa",
        "support": "Organize papéis, decisões e responsabilidades.",
        "scene": "escultura original de balança da justiça em bronze"
      },
      {
        "title": "Benefícios fiscais na importação",
        "support": "Antes de optar, avalie as condições e os riscos envolvidos.",
        "scene": "miniaturas aéreas e marítimas em luz azul"
      },
      {
        "title": "Planejamento tributário",
        "support": "Organizar informações é o primeiro passo para avaliar alternativas.",
        "scene": "coluna de mármore e balança de mesa"
      },
      {
        "title": "Imóvel em inventário?",
        "support": "Verifique a situação documental e busque orientação antes de negociar.",
        "scene": "maquete residencial sobre documentos"
      },
      {
        "title": "Antes de assinar",
        "support": "Leia as cláusulas e tire suas dúvidas.",
        "scene": "contrato fechado, caneta e luz lateral"
      },
      {
        "title": "Documentos em ordem",
        "support": "Monte uma lista do que precisa reunir.",
        "scene": "pastas, carimbos sem marca, papel editorial"
      },
      {
        "title": "Planeje o próximo passo",
        "support": "Busque orientação para seu caso.",
        "scene": "mãos organizando documentos em escritório"
      },
      {
        "title": "Diálogo entre sócios",
        "support": "Discussões claras ajudam na organização.",
        "scene": "mesa de reunião com papéis sem texto"
      },
      {
        "title": "Decisões informadas",
        "support": "Entenda as alternativas antes da escolha.",
        "scene": "balança abstrata sobre pedestal"
      },
      {
        "title": "Direito no cotidiano",
        "support": "Informação jurídica em linguagem clara.",
        "scene": "biblioteca clássica e caderno aberto"
      }
    ]
  },
  {
    "key": "logistics",
    "segment": "transportadora",
    "title": "Rotas & Cargas",
    "cols": 2,
    "rows": 4,
    "referenceCount": 8,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7
    ],
    "background": "#22242a",
    "accent": "#f6c72e",
    "foreground": "#fff8de",
    "font": "Display sans condensada industrial extra-bold",
    "direction": "Amarelo industrial, preto grafite, caminhões em 3D realista, recortes diagonais, curvas de rota; display condensada industrial pesada, palavras em amarelo, diagonais, impactante e legível. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Da estrada ao destino",
        "support": "Planeje coleta, rota, prazo e acompanhamento.",
        "scene": "caminhão amarelo visto de cima e trabalhador com caixa"
      },
      {
        "title": "Armazenagem bem planejada",
        "support": "Embalagem, identificação e organização protegem a operação.",
        "scene": "pilhas de caixas de papelão em armazém"
      },
      {
        "title": "Seu envio, seu destino",
        "support": "Consulte as regiões atendidas.",
        "scene": "entregador com uniforme amarelo, caixas"
      },
      {
        "title": "Qual é a sua carga?",
        "support": "Conte o volume e a necessidade de transporte.",
        "scene": "caminhão amarelo tridimensional em três quartos"
      },
      {
        "title": "Frota em movimento",
        "support": "Conheça as opções de transporte.",
        "scene": "frente de caminhão genérico em pátio"
      },
      {
        "title": "Rotas pelo Brasil",
        "support": "Consulte cobertura, origem, destino e prazo.",
        "scene": "mapa tridimensional e caminhão de carga"
      },
      {
        "title": "5 pontos para avaliar",
        "support": "Cobertura, prazo, rastreamento, embalagem e atendimento.",
        "scene": "caminhão aéreo e mapa de rota"
      },
      {
        "title": "Eficiência em cada etapa",
        "support": "Planeje a coleta e acompanhe a entrega.",
        "scene": "caminhão no cais de carregamento"
      },
      {
        "title": "Antes do embarque",
        "support": "Informe medidas, peso e tipo de carga.",
        "scene": "caixas em plataforma de medição"
      },
      {
        "title": "Armazém organizado",
        "support": "Separação, identificação e fluxo.",
        "scene": "corredores com prateleiras e caixas neutras"
      },
      {
        "title": "A rota certa",
        "support": "Considere distância e condições de coleta.",
        "scene": "mapa gráfico com trajetos e pontos"
      },
      {
        "title": "Equipe que movimenta",
        "support": "Conheça o trabalho por trás da logística.",
        "scene": "trabalhador verificando uma lista de volumes"
      },
      {
        "title": "Embalagem faz diferença",
        "support": "Escolha proteção adequada para cada item.",
        "scene": "caixas abertas e materiais protetores"
      },
      {
        "title": "Orçamento de transporte",
        "support": "Converse sobre a sua demanda.",
        "scene": "veículo e documentos de coleta"
      },
      {
        "title": "Próxima entrega",
        "support": "Organize as informações para cotar.",
        "scene": "caminhão ao amanhecer em estrada limpa"
      }
    ]
  },
  {
    "key": "construction",
    "segment": "construtora",
    "title": "Engenharia em Cena",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#17191b",
    "accent": "#ffd02a",
    "foreground": "#f9f8f2",
    "font": "Sans geométrica monumental extra-bold",
    "direction": "Amarelo de segurança, grafite e branco, arquitetura monumental, capacetes, tipografia geométrica; sans geométrica extra-bold, escala monumental, linhas arquitetônicas, destaques amarelos. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Projetos que ganham forma",
        "support": "Da prancheta à construção.",
        "scene": "fachada de edifício público contemporâneo"
      },
      {
        "title": "Construir o amanhã",
        "support": "Visão técnica em cada etapa.",
        "scene": "capacete com maquete urbana em estúdio"
      },
      {
        "title": "O olhar da engenharia",
        "support": "Planejamento, materiais e execução.",
        "scene": "engenheiro de capacete amarelo"
      },
      {
        "title": "Detalhes no canteiro",
        "support": "Organização começa no trabalho diário.",
        "scene": "trabalhador visto de cima examinando obra"
      },
      {
        "title": "Espaços com propósito",
        "support": "Arquitetura a serviço da cidade.",
        "scene": "prédio institucional com fachada clássica moderna"
      },
      {
        "title": "Edifícios que transformam",
        "support": "Perspectivas para novos projetos.",
        "scene": "torre comercial envidraçada"
      },
      {
        "title": "Da ideia ao espaço",
        "support": "Cada projeto tem suas particularidades.",
        "scene": "fachada de arena moderna"
      },
      {
        "title": "Segurança vem primeiro",
        "support": "Procedimentos e proteção fazem parte da obra.",
        "scene": "capacete e luvas em pedestal"
      },
      {
        "title": "Experiência no detalhe",
        "support": "Acompanhe as etapas com profissionais habilitados.",
        "scene": "engenheiro mais velho analisando plantas"
      },
      {
        "title": "Planejamento de obra",
        "support": "Defina escopo e prioridades.",
        "scene": "plantas, instrumentos de medição e maquete"
      },
      {
        "title": "Materiais e escolhas",
        "support": "Considere função, desempenho e acabamento.",
        "scene": "amostras de concreto e madeira"
      },
      {
        "title": "Acompanhamento técnico",
        "support": "Registre etapas e esclareça dúvidas.",
        "scene": "profissional em reunião de obra"
      },
      {
        "title": "Construção responsável",
        "support": "Planeje o uso de recursos.",
        "scene": "canteiro organizado e iluminação natural"
      },
      {
        "title": "Transforme um espaço",
        "support": "Compartilhe suas ideias com a equipe.",
        "scene": "interior em construção com luz de janela"
      },
      {
        "title": "Seu próximo projeto",
        "support": "Converse sobre necessidades e possibilidades.",
        "scene": "maquete arquitetônica sobre mesa técnica"
      }
    ]
  },
  {
    "key": "fitness",
    "segment": "academia",
    "title": "Treino em Movimento",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#18191d",
    "accent": "#ff7931",
    "foreground": "#faf3eb",
    "font": "Display condensada atlética extra-bold e inclinada",
    "direction": "Academia preta e laranja, iluminação de cinema, atletas reais, formas 3D esportivas e tipografia condensada; display condensada atlética, letras em caixa alta pretas brancas e laranja, títulos em diagonal ou laterais, energia. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Sua força, seu ritmo",
        "support": "Movimento com orientação e constância.",
        "scene": "atleta adulto em academia entre halteres"
      },
      {
        "title": "Construa seu progresso",
        "support": "Cada sessão conta.",
        "scene": "adulto com kettlebell ao lado de blocos esculturais"
      },
      {
        "title": "90 dias, um passo por vez",
        "support": "Planeje uma rotina com metas realistas, sem promessas de resultado.",
        "scene": "grande número três escultural laranja e atleta"
      },
      {
        "title": "Treinar com consciência",
        "support": "Técnica e acompanhamento importam.",
        "scene": "instrutor orientando adulto sentado"
      },
      {
        "title": "Controle é força",
        "support": "Priorize a execução de cada movimento.",
        "scene": "adulto levantando barra com técnica controlada"
      },
      {
        "title": "Um novo hábito",
        "support": "Encontre a rotina que cabe no seu dia.",
        "scene": "adulto chegando à academia com bolsa"
      },
      {
        "title": "Movimento em equipe",
        "support": "Aprenda novos exercícios com orientação.",
        "scene": "treinador orientando exercício de step"
      },
      {
        "title": "Conheça os planos",
        "support": "Consulte modalidades e condições.",
        "scene": "halteres e placas em pedestal laranja"
      },
      {
        "title": "O desafio de hoje",
        "support": "Respeite limites e celebre o progresso.",
        "scene": "adulto com halter em postura estável"
      },
      {
        "title": "Aquecimento importa",
        "support": "Prepare-se para o treino com orientação.",
        "scene": "adulto em exercício de mobilidade"
      },
      {
        "title": "Espaço para evoluir",
        "support": "Explore as modalidades da academia.",
        "scene": "ambiente de academia com equipamentos"
      },
      {
        "title": "Recuperação também conta",
        "support": "Reserve tempo para descanso.",
        "scene": "adulto relaxando após treino, toalha e água"
      },
      {
        "title": "Comece do seu jeito",
        "support": "Busque orientação adequada ao seu nível.",
        "scene": "instrutor explicando equipamento a iniciante"
      },
      {
        "title": "Consistência vale mais",
        "support": "Crie uma rotina que faça sentido para você.",
        "scene": "agenda e acessórios esportivos em bancada"
      },
      {
        "title": "Venha se movimentar",
        "support": "Consulte horários e agende uma visita.",
        "scene": "grupo de adultos em academia bem iluminada"
      }
    ]
  },
  {
    "key": "architecture",
    "segment": "arquitetura",
    "title": "Espaços de Autor",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#202322",
    "accent": "#ff642e",
    "foreground": "#fff5e9",
    "font": "Sans geométrica arquitetônica, contraste de peso",
    "direction": "Arquitetura residencial premium, laranja queimado e carvão, recortes de maquete e fotografias arquitetônicas realistas; sans geométrica arquitetônica, linhas de grade, contraste de peso e escala, títulos elegantes e integrados à fotografia. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Uma visão ganha forma",
        "support": "Projetos que começam com escuta.",
        "scene": "villa contemporânea e planta técnica"
      },
      {
        "title": "Arquitetura em detalhe",
        "support": "Luz, materiais e proporções.",
        "scene": "maquete de casa com interior visível"
      },
      {
        "title": "Espaços singulares",
        "support": "Explore diferentes caminhos de projeto.",
        "scene": "conjunto de três perspectivas de residências"
      },
      {
        "title": "Transforme seu espaço",
        "support": "Pense nas necessidades de quem vive nele.",
        "scene": "casa à beira da piscina"
      },
      {
        "title": "Casa com personalidade",
        "support": "Imagine a atmosfera de cada ambiente.",
        "scene": "residência de vidro iluminada ao anoitecer"
      },
      {
        "title": "Do conceito à execução",
        "support": "Conheça as etapas de um projeto.",
        "scene": "engenheiro com planta e colete laranja"
      },
      {
        "title": "Exterior em harmonia",
        "support": "Paisagismo, luz e convivência.",
        "scene": "jardim e piscina de casa contemporânea"
      },
      {
        "title": "Projetar para viver",
        "support": "Forma e função em diálogo.",
        "scene": "maquete 3D arquitetônica iluminada"
      },
      {
        "title": "Cada escolha conta",
        "support": "Valorize os materiais e os detalhes.",
        "scene": "fachada de madeira e vidro"
      },
      {
        "title": "Luz que transforma",
        "support": "Explore a relação entre ambientes e iluminação.",
        "scene": "interior com luz solar filtrada"
      },
      {
        "title": "Plantas com propósito",
        "support": "Circulação e funcionalidade merecem atenção.",
        "scene": "planta de arquitetura sobre mesa"
      },
      {
        "title": "Materiais que conversam",
        "support": "Texturas, cores e formas em harmonia.",
        "scene": "amostras de madeira e pedra"
      },
      {
        "title": "Do desenho à realidade",
        "support": "Converse sobre o escopo do projeto.",
        "scene": "mãos de arquiteto desenhando"
      },
      {
        "title": "Novas possibilidades",
        "support": "Repense espaços que já existem.",
        "scene": "interior renovado com mobiliário contemporâneo"
      },
      {
        "title": "Comece pelo projeto",
        "support": "Compartilhe suas prioridades.",
        "scene": "arquitetura residencial ao amanhecer"
      }
    ]
  },
  {
    "key": "acai",
    "segment": "acai",
    "title": "Roxo & Sabor",
    "cols": 3,
    "rows": 5,
    "referenceCount": 15,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      14
    ],
    "background": "#50157b",
    "accent": "#ffdc32",
    "foreground": "#fff8f3",
    "font": "Display arredondada bold, lettering lúdico",
    "direction": "Roxo vibrante e amarelo tropical, produto 3D apetitosa fotografia macro, formas curvas e tipografia divertida; display arredondada bold, lúdica roxo-amarelo, acentos gráficos fluidos, tipografia de produto em camadas. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Pausa com sabor",
        "support": "Açaí gelado para acompanhar o dia.",
        "scene": "copo alto de açaí sem marca"
      },
      {
        "title": "Monte do seu jeito",
        "support": "Explore combinações e complementos.",
        "scene": "bowl de açaí com banana e morango"
      },
      {
        "title": "Sabor para compartilhar",
        "support": "Conheça as opções para a família.",
        "scene": "criança sorridente com açaí"
      },
      {
        "title": "O dia pede refresco",
        "support": "Descubra sabores gelados.",
        "scene": "mulher adulta com picolé"
      },
      {
        "title": "Colherada tropical",
        "support": "Frutas e texturas em uma combinação.",
        "scene": "tigela de açaí vista do alto"
      },
      {
        "title": "Dupla de sabores",
        "support": "Experimente combinações de sobremesa.",
        "scene": "sorvete de baunilha e açaí"
      },
      {
        "title": "Seu pedido, sua pausa",
        "support": "Confira as opções de entrega.",
        "scene": "adulto alegre com celular e pedido embalado"
      },
      {
        "title": "Camadas de sabor",
        "support": "Frutas, açaí e complementos.",
        "scene": "copos de açaí com frutas em camadas"
      },
      {
        "title": "Qual é seu favorito?",
        "support": "Escolha o complemento que mais gosta.",
        "scene": "copo com morango e banana"
      },
      {
        "title": "Um momento leve",
        "support": "Saboreie sua sobremesa favorita.",
        "scene": "adulto sorridente com casquinha"
      },
      {
        "title": "Seu cantinho de sabores",
        "support": "Conheça o espaço e o cardápio.",
        "scene": "interior de açaiteria roxa e amarela"
      },
      {
        "title": "Gelado e cremoso",
        "support": "Texturas para experimentar.",
        "scene": "sorvete de chocolate e açaí"
      },
      {
        "title": "Encontre sua próxima pausa",
        "support": "Consulte endereço e horário.",
        "scene": "pin 3D com bowl de açaí"
      },
      {
        "title": "Sabores para descobrir",
        "support": "Explore as opções do cardápio.",
        "scene": "casquinha de sorvete de açaí"
      },
      {
        "title": "Hora de escolher",
        "support": "Qual combinação você pediria hoje?",
        "scene": "adulta sorridente com copo roxo"
      }
    ]
  },
  {
    "key": "sushi",
    "segment": "sushi",
    "title": "Umami Editorial",
    "cols": 3,
    "rows": 4,
    "referenceCount": 11,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      11
    ],
    "background": "#17171a",
    "accent": "#e64636",
    "foreground": "#f7f1e9",
    "font": "Display condensada moderna + serif editorial",
    "direction": "Preto carvão, branco e vermelho vermelhão, fotografia japonesa macro, composição minimalista e recortes 3D; sans display condensada e serif editorial japonesa contemporânea, vermelho e branco, fotográfico e minimalista (sem escrita japonesa inventada). Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Uma mesa de sabores",
        "support": "Explore os combinados do cardápio.",
        "scene": "bandeja de sushi variado"
      },
      {
        "title": "Sushi onde você estiver",
        "support": "Confira as opções de pedido.",
        "scene": "fileira de nigiri em ardósia"
      },
      {
        "title": "Escolha seu combinado",
        "support": "Conheça diferentes peças e sabores.",
        "scene": "bandeja de sushi para viagem"
      },
      {
        "title": "Texturas que surpreendem",
        "support": "Arroz, alga e recheios em equilíbrio.",
        "scene": "peças de maki flutuantes"
      },
      {
        "title": "Noite de sushi",
        "support": "Consulte horários e disponibilidade.",
        "scene": "futomaki entre hashis"
      },
      {
        "title": "Cada peça, um detalhe",
        "support": "Conheça os ingredientes do cardápio.",
        "scene": "close de sushi de salmão"
      },
      {
        "title": "Um toque de tradição",
        "support": "Aprecie o preparo e a apresentação.",
        "scene": "nigiri entre hashis"
      },
      {
        "title": "Sabores para dois",
        "support": "Compartilhe sua seleção favorita.",
        "scene": "dois nigiris de salmão"
      },
      {
        "title": "Momento a dois",
        "support": "Escolha pratos para compartilhar.",
        "scene": "sushi formando um círculo delicado"
      },
      {
        "title": "Seu jantar, suas escolhas",
        "support": "Explore as opções da casa.",
        "scene": "sushi de salmão maçaricado"
      },
      {
        "title": "O frescor no detalhe",
        "support": "Descubra a seleção de peças.",
        "scene": "sushi variado em prato escuro"
      },
      {
        "title": "Conheça os sabores",
        "support": "Compare estilos de sushi e acompanhamentos.",
        "scene": "sushi e recipientes neutros de molho"
      },
      {
        "title": "Como aproveitar",
        "support": "Escolha acompanhamentos que você gosta.",
        "scene": "hashis e gengibre em prato cerâmico"
      },
      {
        "title": "Da cozinha à mesa",
        "support": "Conheça o cuidado com a apresentação.",
        "scene": "mãos preparando sushi"
      },
      {
        "title": "Faça sua seleção",
        "support": "Consulte o cardápio e faça seu pedido.",
        "scene": "seleção de nigiri e maki em bancada"
      }
    ]
  },
  {
    "key": "bistro",
    "segment": "restaurante",
    "title": "Mesa de Autor",
    "cols": 2,
    "rows": 5,
    "referenceCount": 10,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9
    ],
    "background": "#17191b",
    "accent": "#cf9d5f",
    "foreground": "#f8efdd",
    "font": "Serif editorial de alto contraste, refinada",
    "direction": "Gastronomia de luxo, carvão e bronze, iluminação lateral dramática, textura de pedra e tipografia serifada; serif editorial de alto contraste, tracking sofisticado, champanhe e bronze, gastronomia luxuosa. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Uma mesa de possibilidades",
        "support": "Explore o cardápio e escolha seu momento.",
        "scene": "seleção de pratos autorais vista de cima"
      },
      {
        "title": "Descubra outros sabores",
        "support": "Conheça as criações da cozinha.",
        "scene": "três pequenas degustações de chef"
      },
      {
        "title": "Cortes em destaque",
        "support": "Explore os cortes disponíveis.",
        "scene": "carne fatiada com alecrim em tábua"
      },
      {
        "title": "Da brasa à mesa",
        "support": "Escolha seus acompanhamentos.",
        "scene": "seleção de carnes grelhadas e vegetais"
      },
      {
        "title": "Brinde aos encontros",
        "support": "Conheça as bebidas da casa.",
        "scene": "bebida rubi sem álcool em taça"
      },
      {
        "title": "Sabores do mar",
        "support": "Consulte os pratos disponíveis.",
        "scene": "lagosta empratada e bebida cítrica"
      },
      {
        "title": "Por trás do prato",
        "support": "Técnica, ingredientes e cuidado.",
        "scene": "chef preparando carne em tábua"
      },
      {
        "title": "O aroma do preparo",
        "support": "Descubra diferentes estilos de cozinha.",
        "scene": "frigideira com cortes e temperos"
      },
      {
        "title": "Manhã à mesa",
        "support": "Conheça as opções do cardápio de manhã.",
        "scene": "mesa de café da manhã com pratos"
      },
      {
        "title": "Comece com sabor",
        "support": "Explore entradas e acompanhamentos.",
        "scene": "entrada colorida de camarões"
      },
      {
        "title": "Ingredientes em harmonia",
        "support": "Conheça os elementos de cada receita.",
        "scene": "ingredientes frescos organizados"
      },
      {
        "title": "Detalhes do serviço",
        "support": "Reserve tempo para saborear.",
        "scene": "mesa de restaurante com talheres"
      },
      {
        "title": "Sabores da estação",
        "support": "Consulte as sugestões disponíveis.",
        "scene": "prato sazonal colorido"
      },
      {
        "title": "Mesa compartilhada",
        "support": "Planeje uma ocasião especial.",
        "scene": "adultos conversando à mesa"
      },
      {
        "title": "Seu próximo encontro",
        "support": "Consulte horários e reservas.",
        "scene": "mesa pronta em restaurante elegante"
      }
    ]
  },
  {
    "key": "restaurant",
    "segment": "restaurante",
    "title": "À Mesa & Encontros",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#251d19",
    "accent": "#f27937",
    "foreground": "#fff2dd",
    "font": "Serif editorial acolhedora + sans humanista",
    "direction": "Restaurante contemporâneo acolhedor, laranja terroso e preto, comida em close e cenas reais de convivência; serif editorial acolhedora e sans humanista, destaques laranja-terra e creme, alternância de posição. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "O prazer de estar à mesa",
        "support": "Escolha seu próximo encontro.",
        "scene": "mulher adulta jantando em restaurante"
      },
      {
        "title": "Pausa refrescante",
        "support": "Conheça as bebidas da casa.",
        "scene": "mocktail de laranja com gelo"
      },
      {
        "title": "Momentos à mesa",
        "support": "Convide quem faz bem.",
        "scene": "amigos adultos conversando à mesa"
      },
      {
        "title": "Conforto em cada garfada",
        "support": "Explore opções de pratos preparados.",
        "scene": "parmegiana gratinada"
      },
      {
        "title": "Seja bem-vindo",
        "support": "Descubra o ambiente e o cardápio.",
        "scene": "fachada de restaurante em recorte arquitetônico"
      },
      {
        "title": "O sabor do forno",
        "support": "Conheça os pratos quentes disponíveis.",
        "scene": "parmegiana com queijo dourado"
      },
      {
        "title": "Sabores para compartilhar",
        "support": "Explore combinados e porções.",
        "scene": "sushi variado em madeira"
      },
      {
        "title": "Aprecie cada detalhe",
        "support": "Conheça as opções de ingredientes.",
        "scene": "sashimi e sushi bem empratados"
      },
      {
        "title": "Uma mesa, muitas escolhas",
        "support": "Consulte o cardápio de combinados.",
        "scene": "maki e nigiri em prato claro"
      },
      {
        "title": "Almoço com calma",
        "support": "Escolha seu prato e acompanhamento.",
        "scene": "mesa com prato de almoço"
      },
      {
        "title": "Ingredientes em destaque",
        "support": "Desfrute das combinações do cardápio.",
        "scene": "mãos do chef finalizando prato"
      },
      {
        "title": "Um encontro diferente",
        "support": "Planeje o seu jantar.",
        "scene": "mesas em restaurante com luz quente"
      },
      {
        "title": "Hora da sobremesa",
        "support": "Confira os doces disponíveis.",
        "scene": "sobremesa artesanal"
      },
      {
        "title": "Escolha do dia",
        "support": "Pergunte pelas sugestões da cozinha.",
        "scene": "prato com ingredientes frescos"
      },
      {
        "title": "Reserve seu momento",
        "support": "Consulte horários e disponibilidade.",
        "scene": "mesa acolhedora com louça"
      }
    ]
  },
  {
    "key": "butcher",
    "segment": "acougue",
    "title": "Cortes & Brasa",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#211b18",
    "accent": "#d34a32",
    "foreground": "#fff1dc",
    "font": "Display condensada de pôster, textura discreta",
    "direction": "Açougue premium, preto, vermelho e madeira, fotografia macro de carnes e brasa, tipografia condensada; display condensada de pôster robusta com textura discreta, vermelho e creme, produto em close. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Grelha em foco",
        "support": "Escolha o corte para o seu preparo.",
        "scene": "bife grelhado erguido por pegador"
      },
      {
        "title": "Carne moída em destaque",
        "support": "Converse sobre os cortes e o preparo.",
        "scene": "carne moída em tigela e madeira"
      },
      {
        "title": "Seu corte do fim de semana",
        "support": "Explore opções para a brasa.",
        "scene": "medalhões de carne crua e ervas"
      },
      {
        "title": "Sabor de panela",
        "support": "Conheça cortes para receitas de cozimento lento.",
        "scene": "ensopado com carne e legumes"
      },
      {
        "title": "Brasa e sabor",
        "support": "Escolha os acompanhamentos.",
        "scene": "cortes grelhados com pimentas"
      },
      {
        "title": "Praticidade na cozinha",
        "support": "Selecione cortes conforme a receita.",
        "scene": "cortes marmorizados em ardósia"
      },
      {
        "title": "Da bancada à receita",
        "support": "Planeje os ingredientes do dia.",
        "scene": "tomahawk cru e luz quente"
      },
      {
        "title": "Aroma de assado",
        "support": "Explore opções de cortes suínos.",
        "scene": "lombo assado com mostarda e mel"
      },
      {
        "title": "Domingo na brasa",
        "support": "Prepare a sua seleção de ingredientes.",
        "scene": "bife dourado grelhado"
      },
      {
        "title": "Cortes e finalidades",
        "support": "Pergunte qual corte combina com sua receita.",
        "scene": "cortes variados sobre tábua"
      },
      {
        "title": "Organize seu pedido",
        "support": "Confira peso e quantidade necessários.",
        "scene": "açougueiro com tábua de corte limpa"
      },
      {
        "title": "Detalhes do marmoreio",
        "support": "Conheça as características de cada corte.",
        "scene": "macro de carne marmorizada"
      },
      {
        "title": "Da escolha ao preparo",
        "support": "Siga cuidados de higiene e conservação.",
        "scene": "embalagem neutra e bancada limpa"
      },
      {
        "title": "Seu próximo churrasco",
        "support": "Consulte as opções disponíveis.",
        "scene": "grelha e vegetais"
      },
      {
        "title": "Escolha com calma",
        "support": "Conheça a seleção de carnes da casa.",
        "scene": "vitrine de açougue sem marcas"
      }
    ]
  },
  {
    "key": "bar",
    "segment": "bar",
    "title": "Noite & Convivência",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#221d19",
    "accent": "#ffbd39",
    "foreground": "#fff4de",
    "font": "Sans condensada robusta, contraste dourado",
    "direction": "Pub dourado e carvão, retratos descontraídos, petiscos, bebidas sem marca e letras robustas; sans condensada robusta, destaque amarelo/dourado, personalidade de pub com alto contraste. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Encontro marcado",
        "support": "Escolha sua próxima pausa com amigos.",
        "scene": "garrafa sem marca de bebida de gengibre e limão"
      },
      {
        "title": "Um motivo para brindar",
        "support": "Consulte bebidas com e sem álcool.",
        "scene": "personagem adulto 3D estilizado com mocktail"
      },
      {
        "title": "Risadas à mesa",
        "support": "Um espaço para boas conversas.",
        "scene": "amigos adultos sorrindo em pub"
      },
      {
        "title": "Refresco no copo",
        "support": "Explore as opções da casa.",
        "scene": "bebida dourada sem álcool sendo servida"
      },
      {
        "title": "Convite para uma pausa",
        "support": "Conheça o ambiente e o cardápio.",
        "scene": "adulta sorridente com mocktail de hortelã"
      },
      {
        "title": "Combinação da casa",
        "support": "Confira bebidas e porções disponíveis.",
        "scene": "drink cítrico e aperitivos"
      },
      {
        "title": "Mesa de petiscos",
        "support": "Escolha o que compartilhar.",
        "scene": "prato de batatas e anéis de cebola"
      },
      {
        "title": "A música reúne",
        "support": "Consulte a programação da casa.",
        "scene": "músicos adultos de samba em palco"
      },
      {
        "title": "Fim de semana à mesa",
        "support": "Planeje um encontro com amigos.",
        "scene": "adulto sorridente com bebida sem álcool"
      },
      {
        "title": "Sabor para dividir",
        "support": "Conheça as porções do cardápio.",
        "scene": "petiscos em prato escuro"
      },
      {
        "title": "Vem pelo ambiente",
        "support": "Reserve seu momento de convivência.",
        "scene": "interior de pub iluminado"
      },
      {
        "title": "Opções refrescantes",
        "support": "Descubra bebidas sem álcool.",
        "scene": "três mocktails coloridos sem marca"
      },
      {
        "title": "Mesa para a turma",
        "support": "Consulte disponibilidade de reservas.",
        "scene": "mesa de bar com pratos compartilhados"
      },
      {
        "title": "Próximo encontro",
        "support": "Confira a programação antes de sair.",
        "scene": "microfone e instrumentos no palco"
      },
      {
        "title": "Sua noite começa aqui",
        "support": "Consulte horário de funcionamento.",
        "scene": "entrada iluminada de pub"
      }
    ]
  },
  {
    "key": "pizza",
    "segment": "pizzaria",
    "title": "Forno & Fatias",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#85291e",
    "accent": "#f8ac45",
    "foreground": "#fff2df",
    "font": "Display condensada robusta + lettering editorial",
    "direction": "Terracota e vermelho, pizza artesanal em 3D realista, caixas kraft neutras, fotografia de produto quente; display condensada robusta e lettering editorial, terracota, creme, laranja, sobreposição gostosa e dinâmica. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "O momento da pizza",
        "support": "Escolha o sabor que combina com a noite.",
        "scene": "adulto à mesa com pizza"
      },
      {
        "title": "Qual é a sua escolha?",
        "support": "Explore diferentes sabores do cardápio.",
        "scene": "quatro pizzas vistas do alto"
      },
      {
        "title": "Da caixa à primeira fatia",
        "support": "Confira as opções de entrega.",
        "scene": "mão retirando fatia de caixa kraft neutra"
      },
      {
        "title": "Clássico que conquista",
        "support": "Conheça as opções de margherita.",
        "scene": "pizza margherita com manjericão"
      },
      {
        "title": "Toque de personalidade",
        "support": "Explore sabores de frango e temperos.",
        "scene": "pizza de frango apimentado"
      },
      {
        "title": "Pepperoni em foco",
        "support": "Confira os sabores disponíveis.",
        "scene": "pizza de pepperoni"
      },
      {
        "title": "Uma fatia de alegria",
        "support": "Escolha sua combinação favorita.",
        "scene": "mão com fatia e queijo derretido"
      },
      {
        "title": "Sua pizza no caminho",
        "support": "Consulte regiões e condições de entrega.",
        "scene": "ciclista com bolsa de entrega neutra"
      },
      {
        "title": "Hora de abrir a caixa",
        "support": "Compartilhe uma seleção de sabores.",
        "scene": "mãos abrindo caixa de pizza"
      },
      {
        "title": "Por trás da massa",
        "support": "Conheça o preparo e os ingredientes.",
        "scene": "massa sendo preparada sobre farinha"
      },
      {
        "title": "Mais de um sabor",
        "support": "Confira opções de combinações.",
        "scene": "pizzas variadas e ingredientes"
      },
      {
        "title": "Do forno à mesa",
        "support": "Explore o cardápio da casa.",
        "scene": "pizza saindo de forno de pedra"
      },
      {
        "title": "Noite de compartilhar",
        "support": "Organize o pedido para a turma.",
        "scene": "grupo adulto compartilhando pizza"
      },
      {
        "title": "Acompanhamentos",
        "support": "Complete seu pedido conforme o cardápio.",
        "scene": "molhos e fatias em mesa"
      },
      {
        "title": "Escolha e peça",
        "support": "Consulte o menu e faça seu pedido.",
        "scene": "pizza artesanal em destaque"
      }
    ]
  },
  {
    "key": "chicken",
    "segment": "frango-frito",
    "title": "Crocância em Cena",
    "cols": 3,
    "rows": 3,
    "referenceCount": 9,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8
    ],
    "background": "#d9531d",
    "accent": "#ffb04d",
    "foreground": "#fff8ed",
    "font": "Display condensada extra-bold levemente inclinada",
    "direction": "Laranja mandarina, frango frito coreano caramelizado, molhos e migalhas suspensas, volume 3D e tipografia grande; display condensada extra-bold levemente inclinada, laranja e creme, crocância visual com recortes e formas. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Crocância em movimento",
        "support": "Descubra as texturas da casa.",
        "scene": "pedaços de frango crocante suspensos"
      },
      {
        "title": "Molho em destaque",
        "support": "Explore combinações do cardápio.",
        "scene": "adulta segurando frango com hashis"
      },
      {
        "title": "Detalhes que dão sabor",
        "support": "Aprecie a textura e os temperos.",
        "scene": "macro de frango glaceado"
      },
      {
        "title": "Uma camada de sabor",
        "support": "Conheça a seleção de molhos.",
        "scene": "garfo com frango e molho escorrendo"
      },
      {
        "title": "Temperos em cena",
        "support": "Consulte os níveis de picância.",
        "scene": "tigela de frango e vapor estilizado"
      },
      {
        "title": "A primeira mordida",
        "support": "Escolha sua porção favorita.",
        "scene": "adulto provando frango"
      },
      {
        "title": "Som de crocância",
        "support": "Texturas e contraste em cada pedaço.",
        "scene": "frango crocante partido com migalhas"
      },
      {
        "title": "Porções para a turma",
        "support": "Consulte tamanhos e acompanhamentos.",
        "scene": "bandeja de frango e molhos"
      },
      {
        "title": "Picância do seu jeito",
        "support": "Pergunte sobre os níveis disponíveis.",
        "scene": "domo de vidro com frango e pimentas"
      },
      {
        "title": "Da cozinha à mesa",
        "support": "Conheça o processo de preparo.",
        "scene": "chef finalizando frango em cozinha"
      },
      {
        "title": "Molhos que combinam",
        "support": "Escolha os acompanhamentos que prefere.",
        "scene": "tigelas de molhos ao lado de frango"
      },
      {
        "title": "Seu pedido, seu momento",
        "support": "Consulte as condições de entrega.",
        "scene": "embalagem neutra de frango"
      },
      {
        "title": "Sabores em equilíbrio",
        "support": "Explore opções de temperos.",
        "scene": "ingredientes frescos e porção de frango"
      },
      {
        "title": "Mesa entre amigos",
        "support": "Escolha porções para compartilhar.",
        "scene": "mãos adultas compartilhando porção"
      },
      {
        "title": "Hoje tem crocância",
        "support": "Confira o cardápio e faça seu pedido.",
        "scene": "frango frito em prato vibrante"
      }
    ]
  },
  {
    "key": "realty",
    "segment": "imobiliaria",
    "title": "Moradas & Histórias",
    "cols": 2,
    "rows": 4,
    "referenceCount": 8,
    "tiles": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7
    ],
    "background": "#b84d24",
    "accent": "#f9a449",
    "foreground": "#fff8eb",
    "font": "Sans geométrica arredondada + serif editorial suave",
    "direction": "Laranja pêssego e branco, fotografia imobiliária clara, famílias reais, maquetes 3D de casas; sans geométrica arredondada moderna e serif editorial suave, branco e laranja, composições claras e acolhedoras. Hierarquia tipográfica integrada à fotografia: manchetes expressivas, contraste de pesos e cor, escala variável e respiro; evitar texto em faixa retangular genérica. Composições originais, acentuação correta, sem marca externa.",
    "posts": [
      {
        "title": "Seu sonho merece o primeiro passo",
        "support": "Conheça as opções de imóveis que combinam com seus planos.",
        "scene": "consultor atendendo pessoa mais velha"
      },
      {
        "title": "Todo lar tem uma história",
        "support": "Comece a escrever a sua em um novo endereço.",
        "scene": "casal adulto sorrindo em casa"
      },
      {
        "title": "Da locação à casa própria",
        "support": "Descubra os caminhos para conquistar seu imóvel.",
        "scene": "maquete residencial nas mãos"
      },
      {
        "title": "Novos planos, novas chaves",
        "support": "Planeje a próxima etapa da sua vida em um novo lar.",
        "scene": "casal com chaves e miniatura de casa"
      },
      {
        "title": "Contagem regressiva para a casa nova",
        "support": "Organize o orçamento e dê o próximo passo.",
        "scene": "casa contemporânea e relógio dourado"
      },
      {
        "title": "Menos dúvidas, mais clareza",
        "support": "Entenda os documentos e as etapas da compra do imóvel.",
        "scene": "corretora adulta sorrindo"
      },
      {
        "title": "Um lar para cada nova fase",
        "support": "Encontre espaço para crescer, conviver e criar memórias.",
        "scene": "família sorridente em residência"
      },
      {
        "title": "Seu próximo endereço espera por você",
        "support": "Conheça as possibilidades e agende uma visita.",
        "scene": "fachada de residência clara"
      },
      {
        "title": "Visite com atenção",
        "support": "Observe iluminação, espaço e localização.",
        "scene": "interior claro com janelas"
      },
      {
        "title": "Escolha com informação",
        "support": "Verifique documentação e condições.",
        "scene": "chaves e pasta neutra de documentos"
      },
      {
        "title": "Onde você quer morar?",
        "support": "Liste necessidades de localização.",
        "scene": "maquete de bairro e mapa abstrato"
      },
      {
        "title": "Seu estilo de vida",
        "support": "Explore plantas e possibilidades de uso.",
        "scene": "sala de estar familiar"
      },
      {
        "title": "Negocie com clareza",
        "support": "Faça perguntas sobre cada etapa.",
        "scene": "consultor em reunião"
      },
      {
        "title": "Da busca à visita",
        "support": "Organize os imóveis que quer conhecer.",
        "scene": "fachada de prédio residencial"
      },
      {
        "title": "Agende uma conversa",
        "support": "Conte o que você procura.",
        "scene": "residência luminosa e jardim"
      }
    ]
  },
  ...PREMIUM_SOCIAL_NEW_BATCH,
];
export const PREMIUM_SOCIAL_PREFIX = 'premium-social-';
export const PREMIUM_SOCIAL_ROOT = '/brand-references/social-premium/';
export const premiumCollectionId = (board: PremiumSocialBoard) => PREMIUM_SOCIAL_PREFIX + board.key;
export const premiumAssetId = (board: PremiumSocialBoard, slot: number) => premiumCollectionId(board) + '-' + String(slot + 1).padStart(2, '0');
export const premiumAssetUrl = (board: PremiumSocialBoard, slot: number) => PREMIUM_SOCIAL_ROOT + board.key + '/' + String(slot + 1).padStart(2, '0') + '.webp';
export function findPremiumBoard(segment: string, collectionId?: string): PremiumSocialBoard | undefined {
  const canonical = detectSegmentFromFilenameOrText(segment);
  if (!canonical) return undefined;
  const matches = PREMIUM_SOCIAL_BOARDS.filter(b => b.segment === canonical);
  return collectionId ? matches.find(b => premiumCollectionId(b) === collectionId) : matches[0];
}
/** A specialty that is merely the segment label must not disable its own reference board. */
export function isDistinctPremiumSpecialty(segment: string, specialty?: string): boolean {
  if (!specialty?.trim()) return false;
  const segmentId = findExactBrandingSegment(segment) ?? detectSegmentFromFilenameOrText(segment);
  if (segmentId === 'sushi') {
    const words = specialty.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ').trim();
    const genericSushiWords = new Set('eu tenho possuo um uma meu minha restaurante japones japonesa culinaria gastronomia comida sushi e ai faz faca fazer crie criar gere gerar quero gostaria de da do para pra as os 15 postagens posts artes especializado especializada em'.split(' '));
    if (/\b(?:sushi|japones|japonesa)\b/.test(words) && words.split(' ').every(word => genericSushiWords.has(word))) return false;
  }
  return !segmentId || findExactBrandingSegment(specialty) !== segmentId;
}
export function premiumPostDirection(segment: string, index: number, collectionId?: string) {
  const board = findPremiumBoard(segment, collectionId);
  if (!board || !Number.isInteger(index) || index < 1 || index > 15) return undefined;
  const slot = index - 1;
  const concept = board.posts[slot];
  const refSlot = slot % board.referenceCount;
  return { board, concept, referenceId: premiumAssetId(board, refSlot), previewUrl: premiumAssetUrl(board, refSlot),
    composition: ['Fotografia de página inteira com manchete expressiva integrada ao cenário e contraste cromático', 'Composição assimétrica, título escalonado em pesos contrastantes e fotografia dominante', 'Close macro com manchete de alta hierarquia em espaço negativo', 'Recorte editorial em camadas, palavra-chave em escala monumental e elemento 3D', 'Imagem imersiva, tipografia lateral ou central com contraste e margens de segurança'][slot % 5] };
}
export function isBundledPremiumAssetUrl(url: string): boolean {
  return PREMIUM_SOCIAL_BOARDS.some(board => Array.from({length: board.referenceCount}, (_, i) => premiumAssetUrl(board, i)).includes(url));
}

