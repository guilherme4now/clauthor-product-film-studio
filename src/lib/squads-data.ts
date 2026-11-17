export type AgentState = 'idle' | 'thinking' | 'analyzing' | 'writing' | 'reviewing' | 'waiting' | 'done';

export interface AgentCharacter {
  id: string;
  name: string;
  role: string;
  color: string;
  shape: 'orb' | 'hex' | 'shield' | 'pulse';
}

export interface SceneMessage {
  agentId: string;
  state: AgentState;
  text: string;
}

export interface Scene {
  id: number;
  title: string;
  messages: SceneMessage[];
  result?: { label: string; value: string; status: 'pending' | 'done' };
}

export interface Team {
  id: string;
  name: string;
  tagline: string;
  promise: string;
  accent: string;
  agents: AgentCharacter[];
  scenario: string;
  scenes: Scene[];
}

export const squads: Team[] = [
  {
    id: 'reputacao',
    name: 'Time de Gestão de Reputação',
    tagline: 'Resposta a reclamações e avaliações',
    promise: 'Transforma reclamações públicas em conversas respeitosas e humanas.',
    accent: '#e53e3e',
    scenario: 'Reclamação no Reclame Aqui sobre entrega atrasada',
    agents: [
      { id: 'bia', name: 'Bia', role: 'Escuta', color: '#ff6b6b', shape: 'orb' },
      { id: 'theo', name: 'Theo', role: 'Contexto', color: '#4ecdc4', shape: 'hex' },
      { id: 'maya', name: 'Maya', role: 'Resposta', color: '#ffa94d', shape: 'pulse' },
      { id: 'nico', name: 'Nico', role: 'Guardião da marca', color: '#748ffc', shape: 'shield' },
    ],
    scenes: [
      {
        id: 1,
        title: 'A reclamação chega',
        messages: [
          { agentId: 'bia', state: 'analyzing', text: 'A pessoa está frustrada com o prazo. Primeiro vamos reconhecer isso, sem discutir com ela.' },
        ],
      },
      {
        id: 2,
        title: 'Contexto seguro',
        messages: [
          { agentId: 'theo', state: 'thinking', text: 'Encontrei um exemplo fictício de pedido atrasado. Não coloquei CPF, telefone ou número do pedido na resposta pública.' },
        ],
      },
      {
        id: 3,
        title: 'Rascunho da resposta',
        messages: [
          { agentId: 'maya', state: 'writing', text: 'Rascunho: "Sentimos muito pela espera e entendemos sua frustração. Queremos verificar o que aconteceu e resolver com você. Pode nos chamar pelo canal privado indicado?"' },
        ],
      },
      {
        id: 4,
        title: 'Revisão e aprovação',
        messages: [
          { agentId: 'nico', state: 'reviewing', text: 'Tom respeitoso, sem prometer prazo que ainda não foi confirmado. Pronto para revisão humana.' },
        ],
        result: { label: 'Resposta preparada', value: 'Aguardando aprovação', status: 'pending' },
      },
    ],
  },
  {
    id: 'social',
    name: 'Time Comercial',
    tagline: 'Conversa que ajuda a vender',
    promise: 'Interpreta interesse, qualifica e encaminha para o próximo passo certo.',
    accent: '#e11d48',
    scenario: 'Comentário no Instagram: "tenho interesse, como funciona?"',
    agents: [
      { id: 'duda', name: 'Duda', role: 'Radar', color: '#ff6b6b', shape: 'orb' },
      { id: 'leo', name: 'Leo', role: 'Consultor', color: '#4ecdc4', shape: 'hex' },
      { id: 'gui', name: 'Gui', role: 'Próximo passo', color: '#ffa94d', shape: 'pulse' },
    ],
    scenes: [
      {
        id: 1,
        title: 'Sinal detectado',
        messages: [
          { agentId: 'duda', state: 'analyzing', text: 'Chegou um "tenho interesse, como funciona?" no Instagram.' },
        ],
      },
      {
        id: 2,
        title: 'Entender antes de responder',
        messages: [
          { agentId: 'leo', state: 'thinking', text: 'Antes de mandar preço, vou entender o que a pessoa quer alcançar.' },
        ],
      },
      {
        id: 3,
        title: 'Resposta consultiva',
        messages: [
          { agentId: 'duda', state: 'writing', text: 'Resposta sugerida: "Legal! Você quer usar isso para sua equipe ou para atender seus próprios clientes?"' },
        ],
      },
      {
        id: 4,
        title: 'Encaminhamento',
        messages: [
          { agentId: 'gui', state: 'writing', text: 'Quando ela responder, mostramos a opção mais relevante e oferecemos uma conversa com o time.' },
        ],
        result: { label: 'Lead acolhido', value: 'Próximo passo recomendado', status: 'done' },
      },
    ],
  },
  {
    id: 'reacende',
    name: 'Time de Reativação de Clientes',
    tagline: 'Leads adormecidos com humor leve',
    promise: 'Reativa contatos parados com respeito e bom humor — nos bastidores.',
    accent: '#f43f5e',
    scenario: 'Lead que parou de responder há 47 dias',
    agents: [
      { id: 'joca', name: 'Joca', role: 'Detetive do funil', color: '#ff6b6b', shape: 'orb' },
      { id: 'pri', name: 'Pri', role: 'Guardiã do bom senso', color: '#748ffc', shape: 'shield' },
      { id: 'tito', name: 'Tito', role: 'Redator', color: '#4ecdc4', shape: 'hex' },
    ],
    scenes: [
      {
        id: 1,
        title: 'O lead evaporou',
        messages: [
          { agentId: 'joca', state: 'analyzing', text: 'Encontrei um lead que evaporou há 47 dias. Não vou chamar a polícia. Ainda.' },
        ],
      },
      {
        id: 2,
        title: 'Sem culpa, sem cobrança',
        messages: [
          { agentId: 'pri', state: 'thinking', text: 'Sem culpa e sem "só passando para cobrar". Vamos dar uma saída elegante.' },
        ],
      },
      {
        id: 3,
        title: 'Mensagem respeitosa',
        messages: [
          { agentId: 'tito', state: 'writing', text: 'Sugestão: "Oi, Ana! Nossa conversa ficou pausada por aqui. Se ainda fizer sentido, posso retomar do ponto em que paramos. Se não for o momento, tudo bem também."' },
        ],
      },
      {
        id: 4,
        title: 'Pronto e aguardando',
        messages: [
          { agentId: 'joca', state: 'done', text: 'Perfeito. Humor nos bastidores, respeito na mensagem. E nada de mandar sem autorização.' },
        ],
        result: { label: 'Reativação preparada', value: 'Contato respeitoso', status: 'pending' },
      },
    ],
  },
  {
    id: 'juridica',
    name: 'Time Jurídico',
    tagline: 'Análise assistida de contratos',
    promise: 'Lê contratos, organiza riscos e prepara perguntas para uma revisão jurídica profissional.',
    accent: '#dc2626',
    scenario: 'Contrato de prestação de serviços para análise',
    agents: [
      { id: 'lex', name: 'Lex', role: 'Coordenador jurídico', color: '#00d4b8', shape: 'shield' },
      { id: 'clara', name: 'Clara', role: 'Extração e contexto', color: '#65a8ff', shape: 'hex' },
      { id: 'iris', name: 'Íris', role: 'Revisão contratual', color: '#f6b84b', shape: 'orb' },
      { id: 'nilo', name: 'Nilo', role: 'Compliance e dados', color: '#7dd3a7', shape: 'pulse' },
      { id: 'vera', name: 'Vera', role: 'Redação e revisão', color: '#ff718f', shape: 'shield' },
    ],
    scenes: [
      {
        id: 1,
        title: 'Contrato recebido',
        messages: [
          { agentId: 'lex', state: 'analyzing', text: 'Recebi o documento e vou organizar a análise por etapas. Esta é uma análise assistida por IA e não substitui a revisão de um advogado.' },
        ],
      },
      {
        id: 2,
        title: 'Texto e cláusulas identificados',
        messages: [
          { agentId: 'clara', state: 'thinking', text: 'Identifiquei um contrato de prestação de serviços e separei objeto, pagamento, prazo, rescisão e responsabilidades.' },
        ],
      },
      {
        id: 3,
        title: 'Riscos em avaliação',
        messages: [
          { agentId: 'iris', state: 'analyzing', text: 'Encontrei uma cláusula de renovação automática e uma limitação de responsabilidade que merecem negociação.' },
          { agentId: 'nilo', state: 'reviewing', text: 'A cláusula de dados menciona tratamento de informações, mas não localizei detalhes suficientes sobre retenção e incidentes.' },
        ],
      },
      {
        id: 4,
        title: 'Recomendações preparadas',
        messages: [
          { agentId: 'vera', state: 'writing', text: 'Preparei pontos de negociação, perguntas para levar a um advogado e uma redação alternativa apenas como rascunho.' },
        ],
        result: { label: 'Análise estruturada', value: 'Aguardando revisão profissional', status: 'pending' },
      },
    ],
  },
];
