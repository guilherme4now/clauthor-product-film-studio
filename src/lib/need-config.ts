import type { LucideIcon } from 'lucide-react';
import {
  FileText,
  MessageCircle,
  Scale,
  Megaphone,
  Video,
  ShieldCheck,
  TrendingUp,
  Sparkles,
} from 'lucide-react';

export type NeedId =
  | 'content'
  | 'reacende'
  | 'legal'
  | 'marketing'
  | 'video'
  | 'reputation'
  | 'social_seller'
  | 'custom';

export interface BriefingField {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'textarea' | 'select' | 'file';
  required: boolean;
  options?: string[];
}

export interface NeedConfig {
  id: NeedId;
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  squadId: string;
  briefingFields: BriefingField[];
  deliveryPreview: string;
  limitationNotice?: string;
  legalDisclaimer?: string;
}

export const ALLOWED_SQUAD_IDS = [
  'squad-conteudo',
  'squad-reacende',
  'squad-juridico',
  'squad-marketing',
  'squad-videos',
  'squad-reputacao',
  'squad-social-seller',
  'squad-copywriting',
  'squad-redes-sociais',
  'squad-videos-virais',
] as const;

export const needs: NeedConfig[] = [
  {
    id: 'content',
    title: 'Preciso criar 10 posts para esta semana',
    description: 'Crie posts, legendas, roteiros e um calendário de conteúdo.',
    icon: FileText,
    accent: '#e53e3e',
    squadId: 'squad-conteudo',
    briefingFields: [
      { key: 'tema', label: 'Sobre qual tema é o conteúdo?', placeholder: 'Ex.: marketing digital para pequenos negócios', type: 'text', required: true },
      { key: 'publico', label: 'Para qual público?', placeholder: 'Ex.: empreendedores iniciantes', type: 'text', required: true },
      { key: 'canais', label: 'Em quais canais?', placeholder: 'Ex.: Instagram, LinkedIn', type: 'text', required: true },
      { key: 'quantidade', label: 'Quantidade desejada', placeholder: 'Ex.: 10 posts', type: 'text', required: true },
      { key: 'tom', label: 'Tom de voz', placeholder: 'Ex.: profissional mas acessível', type: 'text', required: false },
      { key: 'prazo', label: 'Prazo (se necessário)', placeholder: 'Ex.: esta semana', type: 'text', required: false },
      { key: 'anexo', label: 'Anexar reunião, áudio, vídeo, documento ou briefing', placeholder: '', type: 'file', required: false },
    ],
    deliveryPreview: 'Você receberá: posts, legendas, roteiros e um calendário de conteúdo.',
  },
  {
    id: 'reacende',
    title: 'Preciso responder clientes parados',
    description: 'Analise o contexto e prepare mensagens para sua aprovação.',
    icon: MessageCircle,
    accent: '#f43f5e',
    squadId: 'squad-reacende',
    briefingFields: [
      { key: 'contexto', label: 'Qual é o contexto dos contatos?', placeholder: 'Ex.: orçamento enviado, cliente não respondeu', type: 'textarea', required: true },
      { key: 'tempo', label: 'Há quanto tempo estão parados?', placeholder: 'Ex.: 3 semanas', type: 'text', required: true },
      { key: 'produto', label: 'Qual produto ou serviço foi discutido?', placeholder: 'Ex.: consultoria de marketing', type: 'text', required: true },
      { key: 'canal', label: 'Qual canal será usado?', placeholder: '', type: 'select', required: true, options: ['WhatsApp', 'Instagram', 'E-mail', 'SMS'] },
      { key: 'acao', label: 'Você quer apenas preparar ou também enviar?', placeholder: '', type: 'select', required: true, options: ['Apenas preparar as mensagens', 'Preparar e enviar (requer integração)'] },
    ],
    deliveryPreview: 'Você receberá: mensagens preparadas para cada contato, prontas para sua aprovação.',
    limitationNotice: 'O time de agentes prepara as mensagens. O envio depende de integração e aprovação.',
  },
  {
    id: 'legal',
    title: 'Preciso analisar este contrato',
    description: 'Encontre pontos de atenção e prepare perguntas para revisão profissional.',
    icon: Scale,
    accent: '#dc2626',
    squadId: 'squad-juridico',
    briefingFields: [
      { key: 'objetivo', label: 'Qual é o objetivo da análise?', placeholder: 'Ex.: verificar riscos antes de assinar', type: 'text', required: true },
      { key: 'lado', label: 'Qual lado você representa?', placeholder: 'Ex.: prestador de serviços', type: 'text', required: true },
      { key: 'clausulas', label: 'Há cláusulas específicas para verificar?', placeholder: 'Ex.: prazo, multa, exclusividade', type: 'textarea', required: false },
      { key: 'comparacao', label: 'Há regras, modelo ou documento de comparação?', placeholder: 'Ex.: modelo padrão da empresa', type: 'text', required: false },
      { key: 'anexo', label: 'Anexar o documento', placeholder: '', type: 'file', required: false },
    ],
    deliveryPreview: 'Você receberá: pontos de atenção identificados, riscos e perguntas para levar a um profissional.',
    legalDisclaimer: 'Esta é uma análise assistida por IA e não substitui a revisão de um profissional habilitado.',
  },
  {
    id: 'marketing',
    title: 'Preciso criar uma campanha de marketing',
    description: 'Organize público, oferta, mensagens e próximos testes.',
    icon: Megaphone,
    accent: '#ef4444',
    squadId: 'squad-marketing',
    briefingFields: [
      { key: 'produto', label: 'Qual produto ou serviço será divulgado?', placeholder: 'Ex.: curso online de vendas', type: 'text', required: true },
      { key: 'objetivo', label: 'Qual objetivo?', placeholder: 'Ex.: gerar leads qualificados', type: 'text', required: true },
      { key: 'publico', label: 'Qual público?', placeholder: 'Ex.: vendedores iniciantes', type: 'text', required: true },
      { key: 'oferta', label: 'Qual oferta?', placeholder: 'Ex.: 30% de desconto nos primeiros 100 inscritos', type: 'text', required: false },
      { key: 'canais', label: 'Quais canais?', placeholder: 'Ex.: Instagram, e-mail, YouTube', type: 'text', required: false },
      { key: 'prazo', label: 'Qual prazo?', placeholder: 'Ex.: 2 semanas', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: estratégia, materiais de comunicação e hipóteses de teste — não garantia de vendas.',
  },
  {
    id: 'video',
    title: 'Preciso preparar um vídeo',
    description: 'Crie roteiro, storyboard, descrição de cenas e plano de produção.',
    icon: Video,
    accent: '#e53e3e',
    squadId: 'squad-videos',
    briefingFields: [
      { key: 'objetivo', label: 'Objetivo do vídeo', placeholder: 'Ex.: anúncio de produto no Instagram', type: 'text', required: true },
      { key: 'canal', label: 'Canal de publicação', placeholder: 'Ex.: Reels, YouTube, TikTok', type: 'text', required: true },
      { key: 'publico', label: 'Público', placeholder: 'Ex.: jovens 18-25 interessados em tecnologia', type: 'text', required: true },
      { key: 'duracao', label: 'Duração aproximada', placeholder: 'Ex.: 30 segundos', type: 'text', required: false },
      { key: 'mensagem', label: 'Mensagem principal', placeholder: 'Ex.: meu produto resolve o problema X', type: 'textarea', required: true },
      { key: 'referencia', label: 'Referência visual', placeholder: 'Ex.: vídeos dinâmicos com legendas grandes', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: roteiro, storyboard, descrição de cenas e plano de produção.',
    limitationNotice: 'Nesta etapa, o time de agentes entrega roteiro, storyboard, descrição de cenas e plano de produção. A edição e a renderização dependem de uma integração de vídeo.',
  },
  {
    id: 'reputation',
    title: 'Preciso responder uma reclamação',
    description: 'Analise o contexto e prepare uma resposta respeitosa para aprovação.',
    icon: ShieldCheck,
    accent: '#dc2626',
    squadId: 'squad-reputacao',
    briefingFields: [
      { key: 'reclamacao', label: 'Texto ou origem da reclamação', placeholder: 'Cole aqui a reclamação ou descreva o que aconteceu', type: 'textarea', required: true },
      { key: 'contexto', label: 'Contexto do cliente', placeholder: 'Ex.: cliente há 2 anos, insatisfeito com a entrega', type: 'textarea', required: true },
      { key: 'politica', label: 'Política da empresa', placeholder: 'Ex.: oferecer reembolso ou troca', type: 'text', required: false },
      { key: 'tom', label: 'Tom desejado', placeholder: 'Ex.: empático e profissional', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: uma resposta respeitosa e segura, pronta para sua aprovação.',
    limitationNotice: 'O time de agentes prepara uma resposta para sua aprovação. Ele não publica automaticamente.',
  },
  {
    id: 'social_seller',
    title: 'Preciso entender se este cliente está interessado',
    description: 'Organize os sinais e recomende o próximo passo comercial.',
    icon: TrendingUp,
    accent: '#e11d48',
    squadId: 'squad-social-seller',
    briefingFields: [
      { key: 'origem', label: 'Origem do contato', placeholder: 'Ex.: comentário no Instagram, DM, WhatsApp', type: 'text', required: true },
      { key: 'historico', label: 'Histórico disponível', placeholder: 'Cole aqui a conversa ou descreva a interação', type: 'textarea', required: true },
      { key: 'produto', label: 'Produto ou serviço de interesse', placeholder: 'Ex.: consultoria de vendas', type: 'text', required: true },
      { key: 'objetivo', label: 'Objetivo do próximo contato', placeholder: 'Ex.: agendar uma reunião, enviar proposta', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: análise dos sinais de interesse e recomendação do próximo passo.',
    limitationNotice: 'O time de agentes organiza os sinais e recomenda o próximo passo. Ele não contata o lead nem altera o CRM sem aprovação e integração real.',
  },
  {
    id: 'custom',
    title: 'Tenho outra necessidade',
    description: 'Descreva o que você precisa e a coordenação escolherá o melhor fluxo.',
    icon: Sparkles,
    accent: '#c81e1e',
    squadId: '',
    briefingFields: [
      { key: 'descricao', label: 'Descreva o que você precisa', placeholder: 'Ex.: Tenho uma reunião gravada e quero transformar em conteúdo para Instagram e LinkedIn.', type: 'textarea', required: true },
      { key: 'anexo', label: 'Anexar arquivos (se necessário)', placeholder: '', type: 'file', required: false },
    ],
    deliveryPreview: 'A coordenação vai analisar seu pedido e escolher o melhor fluxo para resolver.',
  },
];

export const needsMap: Record<NeedId, NeedConfig> = Object.fromEntries(
  needs.map((n) => [n.id, n])
) as Record<NeedId, NeedConfig>;

export const FREE_TEXT_EXAMPLE =
  'Ex.: Tenho uma reunião gravada e quero transformar em conteúdo para Instagram e LinkedIn.';

export const DISAMBIGUATION_OPTIONS = [
  { label: 'Criar conteúdo', needId: 'content' as NeedId },
  { label: 'Analisar um documento', needId: 'legal' as NeedId },
  { label: 'Preparar uma campanha', needId: 'marketing' as NeedId },
  { label: 'Descrever novamente', needId: 'custom' as NeedId },
];

export function getNeedById(id: NeedId): NeedConfig | undefined {
  return needsMap[id];
}

export function getNeedBySquadId(squadId: string): NeedConfig | undefined {
  return needs.find((n) => n.squadId === squadId);
}
