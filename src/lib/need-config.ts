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
  | 'spy_concorrentes'
  | 'carrossel_viral'
  | 'oferta_irresistivel'
  | 'closer_dm'
  | 'hooks_3s'
  | 'atendimento_vip'
  | 'seo_organico'
  | 'cfo_lucro'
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
  'squad-spy-concorrentes',
  'squad-carrossel-viral',
  'squad-oferta-irresistivel',
  'squad-closer-dm',
  'squad-hooks-3s',
  'squad-atendimento-vip',
  'squad-seo-organico',
  'squad-cfo-lucro',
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
    id: 'spy_concorrentes',
    title: 'Quero espionar um concorrente e criar um contra-ataque',
    description: 'Mapeie ganchos, promessas e brechas da oferta concorrente.',
    icon: TrendingUp,
    accent: '#f97316',
    squadId: 'squad-spy-concorrentes',
    briefingFields: [
      { key: 'concorrente', label: 'Nome ou link do concorrente', placeholder: 'Ex.: @concorrente ou https://...', type: 'text', required: true },
      { key: 'seu_produto', label: 'Seu produto e diferencial', placeholder: 'O que você vende e por que é melhor', type: 'textarea', required: true },
      { key: 'canal', label: 'Onde quer superar', placeholder: 'Meta Ads, TikTok, Google ou página de vendas', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: mapa de brechas do concorrente e 5 novos ângulos de anúncio prontos.',
  },
  {
    id: 'carrossel_viral',
    title: 'Quero um carrossel viral de 10 slides',
    description: 'Capa magnética, slides prontos para salvar e legenda estratégica.',
    icon: Sparkles,
    accent: '#ec4899',
    squadId: 'squad-carrossel-viral',
    briefingFields: [
      { key: 'tema', label: 'Tema ou ideia central', placeholder: 'Ex.: 5 erros que fazem lojas perder vendas no checkout', type: 'textarea', required: true },
      { key: 'rede', label: 'Rede principal', placeholder: 'Instagram, LinkedIn ou ambos', type: 'text', required: true },
      { key: 'cta', label: 'Chamada final', placeholder: 'Ex.: Salve este post ou comente QUERO', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: texto exato dos 10 slides + legenda + CTA de salvamento.',
  },
  {
    id: 'oferta_irresistivel',
    title: 'Quero montar uma oferta irresistível e VSL',
    description: 'Empilhe valor, bônus, garantia e roteiro de vendas sem baixar preço.',
    icon: TrendingUp,
    accent: '#eab308',
    squadId: 'squad-oferta-irresistivel',
    briefingFields: [
      { key: 'produto', label: 'Produto e preço atual', placeholder: 'Ex.: Curso ou produto físico de R$ 297', type: 'text', required: true },
      { key: 'dor', label: 'Maior dor do comprador', placeholder: 'O que impede o cliente de comprar hoje?', type: 'textarea', required: true },
      { key: 'bonus', label: 'O que você pode incluir de bônus/garantia', placeholder: 'Ex.: 7 dias de garantia, brinde, suporte', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: estrutura da oferta irresistível, bônus, garantia e roteiro de VSL.',
  },
  {
    id: 'closer_dm',
    title: 'Quero scripts de fechamento para Direct e WhatsApp',
    description: 'Respostas humanas para fechar PIX/cartão e contornar objeções.',
    icon: MessageCircle,
    accent: '#10b981',
    squadId: 'squad-closer-dm',
    briefingFields: [
      { key: 'produto', label: 'O que você vende e ticket', placeholder: 'Ex.: Perfume R$ 189 ou consultoria R$ 1.200', type: 'text', required: true },
      { key: 'objecoes', label: 'Principais objeções que recebe', placeholder: 'Ex.: tá caro, vou pensar, frete alto', type: 'textarea', required: true },
      { key: 'canal', label: 'Canal', placeholder: 'WhatsApp, Instagram Direct ou ambos', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: árvore de conversa, respostas para objeções e follow-up de fechamento.',
  },
  {
    id: 'hooks_3s',
    title: 'Quero 10 hooks de 3 segundos para meus vídeos',
    description: 'Aberturas visuais e faladas para multiplicar retenção no início do vídeo.',
    icon: Video,
    accent: '#e11d48',
    squadId: 'squad-hooks-3s',
    briefingFields: [
      { key: 'assunto', label: 'Produto ou assunto do vídeo', placeholder: 'Ex.: Demonstração de sérum anti-manchas', type: 'textarea', required: true },
      { key: 'publico', label: 'Quem precisa parar o scroll', placeholder: 'Ex.: Mulheres de 25 a 45 anos', type: 'text', required: true },
    ],
    deliveryPreview: 'Você receberá: 10 ganchos prontos (texto na tela + fala inicial + cena dos 3s).',
  },
  {
    id: 'atendimento_vip',
    title: 'Quero montar meu agente de atendimento 24h no WhatsApp',
    description: 'Playbook de triagem, FAQ humanizado e agendamento automático.',
    icon: MessageCircle,
    accent: '#06b6d4',
    squadId: 'squad-atendimento-vip',
    briefingFields: [
      { key: 'negocio', label: 'Seu negócio e serviços/produtos', placeholder: 'Ex.: Clínica estética, e-commerce de moda', type: 'textarea', required: true },
      { key: 'duvidas', label: 'Dúvidas mais comuns dos clientes', placeholder: 'Preço, prazo, localização, formas de pagamento', type: 'textarea', required: true },
    ],
    deliveryPreview: 'Você receberá: playbook completo de atendimento 24h, triagem e FAQ humanizado.',
  },
  {
    id: 'seo_organico',
    title: 'Quero ranquear no Google e YouTube sem pagar anúncios',
    description: 'Artigos e pautas SEO com foco em intenção de compra.',
    icon: FileText,
    accent: '#3b82f6',
    squadId: 'squad-seo-organico',
    briefingFields: [
      { key: 'nicho', label: 'Produto ou palavra-chave principal', placeholder: 'Ex.: Perfume árabe masculino original', type: 'text', required: true },
      { key: 'formato', label: 'Formato desejado', placeholder: 'Artigo de blog, roteiro YouTube ou página de venda', type: 'text', required: true },
    ],
    deliveryPreview: 'Você receberá: estrutura de keywords, títulos H2/H3, conteúdo completo e CTA orgânico.',
  },
  {
    id: 'cfo_lucro',
    title: 'Quero calcular margem, preço ideal e CPA máximo',
    description: 'Planejamento financeiro de lucro real para escalar com segurança.',
    icon: ShieldCheck,
    accent: '#eab308',
    squadId: 'squad-cfo-lucro',
    briefingFields: [
      { key: 'custos', label: 'Custo do produto, taxas e preço de venda', placeholder: 'Ex.: Custo R$ 42, taxa 8%, venda R$ 149', type: 'textarea', required: true },
      { key: 'meta', label: 'Meta de lucro ou volume mensal', placeholder: 'Ex.: Lucrar R$ 20 mil/mês', type: 'text', required: false },
    ],
    deliveryPreview: 'Você receberá: margem líquida unitária, CPA máximo de tráfego e sugestão de combos.',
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
