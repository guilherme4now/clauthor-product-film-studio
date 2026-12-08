export type SolutionId =
  | 'conteudo-30-dias'
  | 'recuperar-clientes'
  | 'lancar-oferta'
  | 'responder-leads'
  | 'criar-campanha'
  | 'analisar-vendas';

export type ExecutionStatus =
  | 'Rascunho'
  | 'Briefing incompleto'
  | 'Plano aguardando aprovação'
  | 'Aguardando informações'
  | 'Em execução'
  | 'Aguardando aprovação'
  | 'Entregáveis prontos'
  | 'Em acompanhamento'
  | 'Concluída'
  | 'Pausada'
  | 'Falhou e precisa de atenção';

export type ArtifactKind =
  | 'Documento'
  | 'Planilha'
  | 'Calendário de conteúdo'
  | 'Relatório'
  | 'Pacote de textos'
  | 'Página de produto'
  | 'Checklist'
  | 'Criativo';

export interface SolutionQuestion {
  id: 'goal' | 'audienceChannel' | 'deadline';
  label: string;
  placeholder: string;
  helper: string;
}

export interface SolutionIntegrationRequirement {
  name: string;
  status: 'disponivel' | 'opcional' | 'em_breve';
  note: string;
}

export interface SolutionDefinition {
  id: SolutionId;
  name: string;
  shortDescription: string;
  expectedOutcome: string;
  estimatedTime: string;
  priority: boolean;
  problemSolved: string;
  targetAudience: string;
  initialQuestions: [SolutionQuestion, SolutionQuestion, SolutionQuestion];
  requiredInputs: string[];
  integrations: SolutionIntegrationRequirement[];
  steps: Array<{
    id: string;
    title: string;
    detail: string;
    agentRole: string;
    requiresApproval?: boolean;
  }>;
  deliverables: string[];
  approvalActions: string[];
  sampleResult: {
    title: string;
    summary: string;
    highlights: string[];
  };
  defaultTone: string;
  defaultRestrictions: string;
  defaultSuccessCriteria: string;
}

export interface StructuredBriefing {
  objective: string;
  audience: string;
  offer: string;
  channel: string;
  deadline: string;
  toneOfVoice: string;
  restrictions: string;
  sources: string;
  deliverables: string[];
  successCriteria: string;
}

export interface ExecutionPlanData {
  expectedOutcome: string;
  steps: Array<{
    id: string;
    title: string;
    detail: string;
    agentRole: string;
    requiresApproval: boolean;
  }>;
  deliverables: string[];
  toolsUsed: string[];
  dataAccessed: string[];
  approvalRequiredActions: string[];
  estimatedTime: string;
  consumptionNote: string;
  risksOrMissingInfo: string[];
}

export const SOLUTIONS_CATALOG: SolutionDefinition[] = [
  {
    id: 'conteudo-30-dias',
    name: 'Criar 30 dias de conteúdo',
    shortDescription:
      'Transforme seu produto ou serviço em um calendário completo de 30 dias com posts, legendas, roteiros de Reels e fila de aprovação.',
    expectedOutcome: '30 dias de conteúdo pronto para aprovar, exportar e publicar sem improvisar.',
    estimatedTime: '8 a 15 minutos',
    priority: true,
    problemSolved:
      'Falta de constância nas redes sociais, tempo perdido pensando no que postar e peças desalinhadas com a marca.',
    targetAudience:
      'PMEs brasileiras, clínicas, e-commerces, negócios locais, infoprodutores e times enxutos de marketing.',
    initialQuestions: [
      {
        id: 'goal',
        label: '1. Qual resultado você quer alcançar com esses 30 dias?',
        placeholder: 'Ex.: Atrair clientes no WhatsApp para nosso serviço de estética em São Paulo',
        helper: 'Descreva o produto/serviço e o objetivo comercial principal.',
      },
      {
        id: 'audienceChannel',
        label: '2. Para quem e em quais canais isso é importante?',
        placeholder: 'Ex.: Mulheres 28–50 anos · Instagram (Feed, Reels e Stories) + WhatsApp Status',
        helper: 'Informe público principal e canais onde o conteúdo vai rodar.',
      },
      {
        id: 'deadline',
        label: '3. Quando você precisa disso pronto?',
        placeholder: 'Ex.: Ainda hoje para começar a publicar na segunda-feira',
        helper: 'Define a prioridade e o ritmo das entregas.',
      },
    ],
    requiredInputs: [
      'Produto ou serviço principal',
      'Público-alvo e dores',
      'Objetivo comercial (vendas, agenda, autoridade)',
      'Canais prioritários (Instagram, TikTok, LinkedIn, WhatsApp)',
      'Referências de marca e tom de voz',
    ],
    integrations: [
      { name: 'Postiz (Agendamento social)', status: 'disponivel', note: 'Agendamento opcional após aprovação humana.' },
      { name: 'WhatsApp Business (Evolution)', status: 'opcional', note: 'Envio de aprovações ou pautas para o time.' },
      { name: 'Instagram Direct / Publicação nativa', status: 'em_breve', note: 'Hoje exportável em pacote pronto ou via Postiz.' },
    ],
    steps: [
      {
        id: 'step-briefing',
        title: 'Consolidar contexto da marca e linha editorial',
        detail: 'Organiza pilares de conteúdo, promessas permitidas e restrições do negócio.',
        agentRole: 'Estrategista Editorial',
      },
      {
        id: 'step-calendar',
        title: 'Montar calendário de 30 dias com formatos balanceados',
        detail: 'Distribui posts de atração, autoridade, prova e conversão ao longo de 4 semanas.',
        agentRole: 'Planejador de Conteúdo',
      },
      {
        id: 'step-copy',
        title: 'Redigir legendas, roteiros de Reels e CTAs',
        detail: 'Cria textos prontos para copiar, ganchos dos 3 primeiros segundos e chamadas para WhatsApp.',
        agentRole: 'Redator de Conversão',
      },
      {
        id: 'step-review',
        title: 'Revisar clareza, tom de voz e diretrizes',
        detail: 'Checa palavras proibidas, coerência de oferta e legibilidade em celular.',
        agentRole: 'Revisor de Qualidade',
      },
      {
        id: 'step-approval',
        title: 'Enviar lote para aprovação humana antes de agendar',
        detail: 'Nenhuma publicação ou agendamento externo acontece sem sua autorização explícita.',
        agentRole: 'Governança & Aprovação',
        requiresApproval: true,
      },
    ],
    deliverables: [
      'Calendário de 30 dias',
      'Posts e carrosséis estruturados',
      'Legendas prontas com CTAs',
      'Roteiros de Reels',
      'Ideias de criativos',
      'Fila de aprovação humana',
      'Pacote exportável',
    ],
    approvalActions: [
      'Agendar ou publicar lote de posts nos canais conectados',
      'Enviar pauta para aprovação externa de clientes ou sócios',
    ],
    sampleResult: {
      title: 'Calendário 30 Dias + 12 Roteiros de Reels + 18 Legendas',
      summary: 'Plano completo dividido em 4 semanas com gancho, roteiro cena a cena, legenda e CTA para WhatsApp.',
      highlights: [
        'Semana 1: Quebra de objeções e diagnóstico gratuito',
        'Semana 2: Bastidores e demonstração prática do produto',
        'Semana 3: Comparativo e guia de decisão',
        'Semana 4: Oferta direta com urgência real e CTA no WhatsApp',
      ],
    },
    defaultTone: 'Direto, confiável, brasileiro e focado em resultado prático',
    defaultRestrictions: 'Não inventar depoimentos, números falsos ou promessas exageradas',
    defaultSuccessCriteria: '30 dias de pauta aprovados com CTAs claros para gerar conversas comerciais',
  },
  {
    id: 'recuperar-clientes',
    name: 'Recuperar clientes parados',
    shortDescription:
      'Segmente clientes inativos ou orçamentos sem resposta, gere mensagens personalizadas de retomada e aprove cada envio antes do disparo.',
    expectedOutcome: 'Lista priorizada + mensagens personalizadas prontas para reabrir conversas no WhatsApp.',
    estimatedTime: '6 a 12 minutos',
    priority: true,
    problemSolved:
      'Dinheiro parado na base de clientes antigos e leads que pediram orçamento mas nunca mais responderam.',
    targetAudience:
      'Lojas, clínicas, prestadores de serviço, B2B comercial e operações que vendem pelo WhatsApp.',
    initialQuestions: [
      {
        id: 'goal',
        label: '1. Qual resultado você quer alcançar com a reativação?',
        placeholder: 'Ex.: Reativar clientes que compraram há mais de 60 dias com condição especial',
        helper: 'Informe o tipo de cliente parado e a condição ou motivo do contato.',
      },
      {
        id: 'audienceChannel',
        label: '2. Para quem e em qual canal vamos abordar?',
        placeholder: 'Ex.: 45 clientes inativos da base · WhatsApp Business (abordagem 1 a 1 consultiva)',
        helper: 'Defina perfil da lista e canal principal de contato.',
      },
      {
        id: 'deadline',
        label: '3. Quando você precisa iniciar os contatos?',
        placeholder: 'Ex.: Começar os primeiros envios amanhã às 9h',
        helper: 'Ajuda a organizar lotes seguros de envio.',
      },
    ],
    requiredInputs: [
      'Lista de clientes ou resumo do CRM',
      'Última compra ou interação registrada',
      'Oferta ou motivo legítimo de retomada',
      'Regras de abordagem e horário comercial',
      'Canal de contato (WhatsApp ou e-mail)',
    ],
    integrations: [
      { name: 'WhatsApp Business (Evolution)', status: 'disponivel', note: 'Disparo somente após aprovação item a item ou por lote.' },
      { name: 'CRM / Planilha CSV', status: 'opcional', note: 'Você pode colar a lista no briefing ou importar em breve.' },
      { name: 'Gmail / E-mail comercial', status: 'em_breve', note: 'Textos prontos para copiar e enviar hoje.' },
    ],
    steps: [
      {
        id: 'step-segment',
        title: 'Segmentar contatos por tempo de inatividade e potencial',
        detail: 'Separa clientes quentes (orçamento recente), base recorrente e inativos antigos.',
        agentRole: 'Analista de Base Comercial',
      },
      {
        id: 'step-priority',
        title: 'Definir prioridade e cadência segura de contato',
        detail: 'Organiza quem abordar primeiro para gerar caixa rápido sem parecer spam.',
        agentRole: 'Estrategista de Retenção',
      },
      {
        id: 'step-messages',
        title: 'Redigir mensagens personalizadas por segmento',
        detail: 'Cria variações naturais em português do Brasil com próximo passo claro.',
        agentRole: 'Especialista em WhatsApp Comercial',
      },
      {
        id: 'step-approval',
        title: 'Solicitar aprovação humana antes de qualquer envio',
        detail: 'Exibe exatamente quem vai receber, o texto completo e a permissão necessária.',
        agentRole: 'Governança & Aprovação',
        requiresApproval: true,
      },
      {
        id: 'step-followup',
        title: 'Preparar roteiro de acompanhamento das respostas',
        detail: 'Define respostas rápidas para quem pedir preço, pedir prazo ou não tiver interesse.',
        agentRole: 'Coordenador Comercial',
      },
    ],
    deliverables: [
      'Segmentação da base',
      'Lista priorizada por potencial',
      'Mensagens personalizadas por grupo',
      'Próximo passo recomendado',
      'Fila de aprovação de envio',
      'Checklist de acompanhamento de respostas',
    ],
    approvalActions: [
      'Enviar lote de mensagens no WhatsApp para clientes selecionados',
      'Atualizar status de contato no CRM',
    ],
    sampleResult: {
      title: 'Segmentação em 3 faixas + 9 mensagens prontas para WhatsApp',
      summary: 'Abordagem consultiva sem cara de robô, separada por tempo sem compra e objeção provável.',
      highlights: [
        'Faixa A (orçamento nos últimos 15 dias): retomada leve focada em dúvida pendente',
        'Faixa B (clientes há 60–120 dias): check-in de reposição + condição exclusiva',
        'Faixa C (inativos +120 dias): pesquisa curta de 1 pergunta para reabrir diálogo',
      ],
    },
    defaultTone: 'Humano, educado, direto ao ponto, sem linguagem robótica',
    defaultRestrictions: 'Nunca disparar sem aprovação prévia; respeitar horário comercial e descadastro',
    defaultSuccessCriteria: 'Reabrir conversas qualificadas no WhatsApp com alta taxa de resposta positiva',
  },
  {
    id: 'lancar-oferta',
    name: 'Lançar uma oferta',
    shortDescription:
      'Estruture posicionamento, oferta irresistível, página de produto, criativos, sequência de WhatsApp e checklist completo de lançamento.',
    expectedOutcome: 'Kit completo de lançamento pronto para colocar no ar com controle e aprovações claras.',
    estimatedTime: '12 a 20 minutos',
    priority: true,
    problemSolved:
      'Ofertas lançadas de última hora, sem argumento claro, página fraca e comunicação desconectada entre anúncio e WhatsApp.',
    targetAudience:
      'Empresas lançando produto novo, condição sazonal, combo promocional ou serviço premium.',
    initialQuestions: [
      {
        id: 'goal',
        label: '1. Qual oferta ou produto você quer lançar e qual a meta?',
        placeholder: 'Ex.: Combo de Natal com 15 fotos profissionais por R$ 50 no Pix — meta de 100 vendas',
        helper: 'Inclua produto, preço ou condição especial e objetivo.',
      },
      {
        id: 'audienceChannel',
        label: '2. Para quem é essa oferta e onde ela será divulgada?',
        placeholder: 'Ex.: Donos de pets e pequenas marcas · Instagram Ads + página própria + WhatsApp',
        helper: 'Canais de aquisição e fechamento.',
      },
      {
        id: 'deadline',
        label: '3. Qual a data prevista para ir ao ar?',
        placeholder: 'Ex.: Lançamento em 5 dias',
        helper: 'Define o cronograma regressivo e o checklist.',
      },
    ],
    requiredInputs: [
      'Produto ou serviço da oferta',
      'Público-alvo principal',
      'Preço e condições de pagamento',
      'Data de abertura e encerramento',
      'Diferenciais e garantias reais',
      'Ativos existentes (fotos, links, identidade)',
    ],
    integrations: [
      { name: 'Estúdio de Fotos & Criativos CLauthor', status: 'disponivel', note: 'Criação de peças visuais e fotos 2K integradas.' },
      { name: 'WhatsApp Business (Evolution)', status: 'disponivel', note: 'Sequência de abertura e lembrete após aprovação.' },
      { name: 'Shopify / Nuvemshop', status: 'em_breve', note: 'Copy da página exportável em documento pronto.' },
    ],
    steps: [
      {
        id: 'step-positioning',
        title: 'Definir posicionamento, promessa e estrutura da oferta',
        detail: 'Organiza benefício central, ancoragem de preço, bônus reais e garantia.',
        agentRole: 'Estrategista de Oferta',
      },
      {
        id: 'step-landing',
        title: 'Redigir estrutura completa da página de produto',
        detail: 'Headline, dobra principal, prova, quebra de objeções, FAQ e CTA.',
        agentRole: 'Copywriter de Conversão',
      },
      {
        id: 'step-campaign',
        title: 'Criar campanha, ideias de criativos e sequência de mensagens',
        detail: 'Alinha anúncios, posts de aquecimento e mensagens de fechamento no WhatsApp.',
        agentRole: 'Diretor de Campanha',
      },
      {
        id: 'step-checklist',
        title: 'Montar checklist operacional e painel de acompanhamento',
        detail: 'Lista cada verificação antes de abrir carrinho ou ativar mídia.',
        agentRole: 'Gestor de Lançamento',
      },
      {
        id: 'step-approval',
        title: 'Aprovar copy, preço e disparos antes de publicar',
        detail: 'Garante validação humana em qualquer alteração de preço, página ou mensagem externa.',
        agentRole: 'Governança & Aprovação',
        requiresApproval: true,
      },
    ],
    deliverables: [
      'Documento de posicionamento e oferta',
      'Copy completa da página de produto',
      'Plano de campanha e ângulos de criativos',
      'Sequência de mensagens para WhatsApp',
      'Checklist de lançamento',
      'Guia de acompanhamento de vendas',
    ],
    approvalActions: [
      'Publicar página ou alterar preço da oferta',
      'Disparar sequência de abertura no WhatsApp',
      'Ativar campanha ou anúncios',
    ],
    sampleResult: {
      title: 'Dossiê de Oferta + Página de Produto + Sequência de 5 Mensagens',
      summary: 'Todos os textos alinhados do anúncio até o fechamento no WhatsApp, prontos para revisão e publicação.',
      highlights: [
        'Proposta de valor objetiva e ancoragem transparente de preço',
        'Estrutura de página em 7 blocos pensada para celular',
        'Sequência de aquecimento, abertura e último dia no WhatsApp',
      ],
    },
    defaultTone: 'Claro, persuasivo sem exagero, focado em transparência e valor real',
    defaultRestrictions: 'Não criar escassez falsa nem alterar preços sem aprovação explícita',
    defaultSuccessCriteria: 'Oferta publicada no prazo com página, criativos e WhatsApp alinhados',
  },
  {
    id: 'responder-leads',
    name: 'Responder novos leads',
    shortDescription:
      'Padronize o primeiro atendimento, qualifique interesse em segundos e encaminhe oportunidades quentes para fechamento.',
    expectedOutcome: 'Fluxo de qualificação + scripts de resposta rápida prontos para reduzir perda de leads.',
    estimatedTime: '5 a 10 minutos',
    priority: false,
    problemSolved: 'Demora para responder novos leads no WhatsApp e falta de critério para priorizar quem está pronto para comprar.',
    targetAudience: 'Empresas com entrada diária de leads via Instagram, anúncios ou site.',
    initialQuestions: [
      {
        id: 'goal',
        label: '1. Qual resultado você quer no atendimento de novos leads?',
        placeholder: 'Ex.: Qualificar leads de anúncios em menos de 2 minutos e agendar reunião',
        helper: 'Informe o objetivo do atendimento inicial.',
      },
      {
        id: 'audienceChannel',
        label: '2. Quem chega e por qual canal?',
        placeholder: 'Ex.: Empresários interessados em consultoria · WhatsApp e Instagram Direct',
        helper: 'Canal principal e perfil de quem entra em contato.',
      },
      {
        id: 'deadline',
        label: '3. Quando você quer colocar o fluxo em uso?',
        placeholder: 'Ex.: Hoje ainda',
        helper: 'Prazo desejado para o playbook.',
      },
    ],
    requiredInputs: ['Perguntas de qualificação', 'Critério de lead quente', 'Canal de entrada', 'Horário de atendimento'],
    integrations: [
      { name: 'WhatsApp Business (Evolution)', status: 'disponivel', note: 'Atendimento assistido com regras de resposta configuráveis.' },
      { name: 'CRM externo', status: 'em_breve', note: 'Exportação manual do resumo hoje.' },
    ],
    steps: [
      { id: 's1', title: 'Definir critérios de qualificação', detail: 'Separa curiosos, orçamento incompatível e prontos para compra.', agentRole: 'Especialista Comercial' },
      { id: 's2', title: 'Criar roteiro de respostas rápidas', detail: 'Boas-vindas, diagnóstico em 3 perguntas e contorno de objeções.', agentRole: 'Redator Comercial' },
      { id: 's3', title: 'Aprovar regras de envio automático', detail: 'Validação humana antes de ativar respostas externas.', agentRole: 'Governança & Aprovação', requiresApproval: true },
    ],
    deliverables: ['Playbook de qualificação', 'Scripts de WhatsApp', 'Critérios de priorização', 'Regras de aprovação'],
    approvalActions: ['Ativar resposta assistida em números de clientes no WhatsApp'],
    sampleResult: {
      title: 'Playbook de Qualificação em 3 Perguntas + Scripts de Fechamento',
      summary: 'Fluxo objetivo para responder rápido e transferir leads quentes para o vendedor.',
      highlights: ['Abertura natural em 15 segundos', '3 perguntas de qualificação sem atrito', 'Resumo pronto para o vendedor assumir'],
    },
    defaultTone: 'Ágil, cordial e consultivo',
    defaultRestrictions: 'Nunca fechar contrato ou prometer desconto sem autorização humana',
    defaultSuccessCriteria: 'Responder 100% dos leads novos com triagem clara',
  },
  {
    id: 'criar-campanha',
    name: 'Criar uma campanha',
    shortDescription:
      'Monte ângulos de anúncio, textos, roteiros de criativos e plano de testes pronto para rodar com foco em ROI.',
    expectedOutcome: 'Estrutura de campanha completa com 3 ângulos testáveis, copys e checklist de veiculação.',
    estimatedTime: '10 a 15 minutos',
    priority: false,
    problemSolved: 'Verba desperdiçada com anúncios genéricos e criativos sem gancho claro.',
    targetAudience: 'Negócios que anunciam no Meta Ads, Google ou WhatsApp.',
    initialQuestions: [
      {
        id: 'goal',
        label: '1. O que você quer vender ou captar com essa campanha?',
        placeholder: 'Ex.: Gerar mensagens qualificadas no WhatsApp para pacote mensal',
        helper: 'Objetivo e oferta anunciada.',
      },
      {
        id: 'audienceChannel',
        label: '2. Qual público e plataforma de anúncios?',
        placeholder: 'Ex.: Empreendedores locais · Meta Ads (Reels e Stories)',
        helper: 'Plataforma e segmentação.',
      },
      {
        id: 'deadline',
        label: '3. Quando a campanha precisa subir?',
        placeholder: 'Ex.: Em 3 dias',
        helper: 'Prazo para aprovar peças e textos.',
      },
    ],
    requiredInputs: ['Oferta', 'Verba estimada', 'Canal de mídia', 'Destino do clique'],
    integrations: [
      { name: 'Estúdio de Criativos CLauthor', status: 'disponivel', note: 'Geração de imagens e roteiros integrados.' },
      { name: 'Meta Ads / Google Ads', status: 'em_breve', note: 'Pacote pronto para subir no gerenciador após aprovação.' },
    ],
    steps: [
      { id: 'c1', title: 'Definir 3 ângulos de mensagem', detail: 'Dor principal, prova prática e oferta direta.', agentRole: 'Estrategista de Mídia' },
      { id: 'c2', title: 'Redigir anúncios e roteiros visuais', detail: 'Títulos, textos principais, ganchos e CTAs.', agentRole: 'Copywriter de Performance' },
      { id: 'c3', title: 'Revisão e aprovação antes de publicar', detail: 'Validação de verba, promessas e destino.', agentRole: 'Governança & Aprovação', requiresApproval: true },
    ],
    deliverables: ['Plano de campanha', '9 variações de copy', 'Roteiros de criativos', 'Checklist de testes'],
    approvalActions: ['Publicar anúncios ou alterar orçamento em conta externa'],
    sampleResult: {
      title: 'Estrutura de Campanha com 3 Ângulos + 9 Anúncios Prontos',
      summary: 'Matriz pronta para testar criativos sem gastar verba no escuro.',
      highlights: ['3 ganchos distintos para os primeiros 3 segundos', 'Textos curtos e longos para Feed e Stories', 'Plano de leitura de métricas em 72h'],
    },
    defaultTone: 'Objetivo, claro e orientado a ação',
    defaultRestrictions: 'Respeitar políticas de anúncios e não fazer promessas irreais',
    defaultSuccessCriteria: 'Campanha aprovada com matriz clara de criativos e metas de custo por lead',
  },
  {
    id: 'analisar-vendas',
    name: 'Analisar minhas vendas',
    shortDescription:
      'Identifique onde as vendas estão travando (tráfego, atendimento, oferta ou recorrência) e receba um plano de correção priorizado.',
    expectedOutcome: 'Relatório diagnóstico claro + plano de ação de 14 dias ordenado por impacto.',
    estimatedTime: '8 a 12 minutos',
    priority: false,
    problemSolved: 'Queda nas vendas sem clareza se o gargalo está na aquisição, na proposta ou no follow-up comercial.',
    targetAudience: 'Fundadores, gestores comerciais e donos de negócios que precisam virar o jogo rápido.',
    initialQuestions: [
      {
        id: 'goal',
        label: '1. O que aconteceu com suas vendas recentemente?',
        placeholder: 'Ex.: Queda de 30% no fechamento pelo WhatsApp nos últimos 45 dias',
        helper: 'Conte o sintoma principal e o período.',
      },
      {
        id: 'audienceChannel',
        label: '2. Qual o canal principal de vendas e ticket médio?',
        placeholder: 'Ex.: Venda consultiva no WhatsApp · ticket médio de R$ 450',
        helper: 'Ajuda a localizar o gargalo certo.',
      },
      {
        id: 'deadline',
        label: '3. Quando você quer revisar o plano de ação?',
        placeholder: 'Ex.: Para a reunião comercial de amanhã',
        helper: 'Define a profundidade do relatório.',
      },
    ],
    requiredInputs: ['Resumo de vendas ou números recentes', 'Canais de entrada', 'Principais objeções ouvidas'],
    integrations: [
      { name: 'Planilha / Dados colados no briefing', status: 'disponivel', note: 'Análise imediata com os números que você informar.' },
      { name: 'Google Sheets / CRM', status: 'em_breve', note: 'Conexão automática em breve.' },
    ],
    steps: [
      { id: 'a1', title: 'Mapear funil e localizar gargalos', detail: 'Separa problemas de topo de funil, conversão e retenção.', agentRole: 'Analista de Receita' },
      { id: 'a2', title: 'Priorizar ações de 14 dias por impacto', detail: 'Lista o que traz caixa primeiro com menor esforço.', agentRole: 'Consultor Comercial' },
      { id: 'a3', title: 'Validar recomendações sensíveis', detail: 'Qualquer mudança de preço ou política passa por aprovação.', agentRole: 'Governança & Aprovação', requiresApproval: true },
    ],
    deliverables: ['Relatório de diagnóstico', 'Mapa de gargalos', 'Plano de ação de 14 dias', 'Checklist de acompanhamento'],
    approvalActions: ['Alterar tabela de preços ou política comercial'],
    sampleResult: {
      title: 'Diagnóstico de Queda de Vendas + Plano de Recuperação 14 Dias',
      summary: 'Análise direta ao ponto com causas prováveis, hipóteses a validar e ações imediatas.',
      highlights: ['Separação entre queda de demanda vs. queda de conversão', '5 ações rápidas para executar nesta semana', 'Indicadores semanais para acompanhar recuperação'],
    },
    defaultTone: 'Analítico, honesto, sem rodeios e focado em decisão',
    defaultRestrictions: 'Sinalizar claramente quando faltar algum dado real antes de concluir',
    defaultSuccessCriteria: 'Plano de 14 dias claro e acionável pronto para a equipe executar',
  },
];

export function getSolutionById(id?: string | null): SolutionDefinition {
  return SOLUTIONS_CATALOG.find((s) => s.id === id) ?? SOLUTIONS_CATALOG[0];
}

export function buildBriefingFromAnswers(
  solution: SolutionDefinition,
  answers: { goal: string; audienceChannel: string; deadline: string },
): StructuredBriefing {
  const goal = answers.goal.trim() || solution.initialQuestions[0].placeholder.replace(/^Ex\.:\s*/i, '');
  const audienceChannel =
    answers.audienceChannel.trim() || solution.initialQuestions[1].placeholder.replace(/^Ex\.:\s*/i, '');
  const deadline = answers.deadline.trim() || solution.initialQuestions[2].placeholder.replace(/^Ex\.:\s*/i, '');

  const parts = audienceChannel.split('·').map((p) => p.trim()).filter(Boolean);
  const audience = parts[0] || audienceChannel;
  const channel = parts[1] || 'Instagram e WhatsApp';

  return {
    objective: goal,
    audience,
    offer: goal,
    channel,
    deadline,
    toneOfVoice: solution.defaultTone,
    restrictions: solution.defaultRestrictions,
    sources: 'Briefing inicial informado pelo usuário + diretrizes da solução',
    deliverables: [...solution.deliverables],
    successCriteria: solution.defaultSuccessCriteria,
  };
}

export function buildExecutionPlan(
  solution: SolutionDefinition,
  briefing: StructuredBriefing,
): ExecutionPlanData {
  const risks: string[] = [];
  if (briefing.sources.toLowerCase().includes('briefing inicial') && !briefing.sources.toLowerCase().includes('contexto')) {
    risks.push('Sem arquivos de marca anexados: o resultado usará apenas o briefing estruturado (você poderá ajustar antes de aprovar).');
  }
  const hasUpcomingIntegration = solution.integrations.some((i) => i.status === 'em_breve');
  if (hasUpcomingIntegration) {
    risks.push('Integrações marcadas como "Em breve" entregarão pacotes prontos para exportação e uso manual — nenhuma ação externa falsa será simulada.');
  }

  return {
    expectedOutcome: solution.expectedOutcome,
    steps: solution.steps.map((s) => ({
      id: s.id,
      title: s.title,
      detail: s.detail,
      agentRole: s.agentRole,
      requiresApproval: Boolean(s.requiresApproval),
    })),
    deliverables: briefing.deliverables,
    toolsUsed: solution.integrations.map((i) =>
      i.status === 'disponivel' ? i.name : `${i.name} (${i.status === 'opcional' ? 'opcional' : 'exportação manual'})`,
    ),
    dataAccessed: [
      'Briefing estruturado desta execução',
      briefing.sources,
    ],
    approvalRequiredActions: solution.approvalActions,
    estimatedTime: solution.estimatedTime,
    consumptionNote: 'Uso incluído no seu plano atual · consumo detalhado disponível em Configurações → Faturamento.',
    risksOrMissingInfo: risks,
  };
}
