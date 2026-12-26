import { exportWebsiteHtml, sanitizeSiteText, type WebsiteBlock, type WebsiteProject } from '@/lib/brand-launch/website';
import { getNativeSitePreset, type NativeSitePresetId } from '@/lib/brand-launch/website-presets';

const DETAILS: Record<NativeSitePresetId, readonly [string,string,string]> = {
  brasa: ['Explore os pratos da casa e sugestões da cozinha.','Escolha uma data para um almoço ou jantar.','Planeje encontros especiais à mesa.'],
  vertice: ['Conheça residências e possibilidades de compra.','Encontre opções de moradia para diferentes momentos da vida.','Converse sobre localização, perfil e necessidades do seu próximo imóvel.'],
  aureva: ['Saiba como funciona a primeira consulta.','Conheça as áreas de atendimento e orientações da equipe.','Consulte horários e disponibilidade.'],
  lunera: ['Peças e combinações para vestir o cotidiano.','Conheça formas atemporais e materiais da coleção.','Explore as novidades e próximas referências da marca.'],
  navalha: ['Conheça os estilos de corte e finalização.','Descubra as opções de cuidado e acabamento da barba.','Combine corte e barba em um atendimento.'],
  patuzu: ['Conheça as opções de cuidado para cães e gatos.','Explore acessórios e itens para a rotina do seu pet.','Consulte os horários e serviços disponíveis.'],
  nexori: ['Conheça possibilidades de simplificar fluxos de trabalho.','Explore conexões com ferramentas da sua operação.','Solicite uma apresentação da solução.'],
  velluna: ['Descubra a direção visual e as linhas da marca.','Explore formatos, texturas e possibilidades de uso.','Converse com a equipe sobre disponibilidade e detalhes.'],
  pulso: ['Descubra nossa estrutura para treinar com autonomia.','Conheça as atividades coletivas disponíveis.','Converse com a equipe sobre acompanhamento individual.'],
  maralto: ['Conheça opções de hospedagem e conforto.','Descubra atividades, passeios e momentos de descanso.','Consulte períodos e disponibilidades.'],
  veritas: ['Informações sobre questões civis e relações jurídicas.','Orientação para demandas e decisões da atividade empresarial.','Conheça as formas de atendimento e análise da sua situação.'],
  floratta: ['Organize as etapas da celebração com uma proposta personalizada.','Descubra possibilidades de ambientação e direção visual.','Converse sobre a coordenação do dia do evento.'],
  lume: ['Conheça propostas de retratos e ensaios personalizados.','Descubra projetos de imagem para marcas e produtos.','Explore possibilidades de produção de filmes e conteúdos.'],
  alicerce: ['Organize os requisitos e etapas de um projeto.','Conheça as possibilidades de execução da obra.','Converse sobre acompanhamento e organização dos processos.'],
};

/** Actual HTML exported by the same builder used for customer sites. No network/AI operations in demo mode. */
export function createNativeDemoSite(id: NativeSitePresetId, brandName?: string): WebsiteProject {
  const preset = getNativeSitePreset(id);
  if (!preset) throw new Error('Template não encontrado.');
  const name = sanitizeSiteText(brandName?.trim() || preset.name, 60) || preset.name;
  const blocks: WebsiteBlock[] = [
    { id:'hero', kind:'hero', label:'Apresentação', enabled:true, eyebrow:preset.label, title:preset.headline,
      subtitle:preset.description, ctaLabel:preset.cta, ctaHref:'#oferta' },
    { id:'products', kind:'products', label:'Serviços e produtos', enabled:true, title:preset.sectionTitle,
      items:preset.services.map((title,index)=>({title,description:DETAILS[id][index]})) },
    { id:'about', kind:'about', label:'Sobre', enabled:true, title:`Conheça a ${name}`, body:preset.description },
    { id:'faq', kind:'faq', label:'Perguntas frequentes', enabled:true, title:'Perguntas frequentes', faqs:[
      {question:'Como conhecer as opções?',answer:'Explore as seções acima ou entre em contato para saber mais.'},
      {question:'Como solicitar informações?',answer:'O formulário abaixo demonstra como ficará o atendimento no site.'},
    ] },
    { id:'contact', kind:'contact', label:'Contato', enabled:true, eyebrow:'Contato', title:'Vamos conversar?',
      subtitle:'Formulário demonstrativo para visualizar o layout.', ctaLabel:'Enviar demonstração' },
    { id:'footer', kind:'footer', label:'Rodapé', enabled:true, title:name, subtitle:'Modelo conceitual de site · CLauthor' },
  ];
  return {
    brandName:name,segment:preset.segment,segmentLabel:preset.label,theme:preset.theme,layoutPreset:preset.id,
    subdomain:`demo-${id}`,customDomain:'',published:false,publishedAt:null,
    primaryColor:'#171717',secondaryColor:'#F5F3EE',accentColor:preset.accent,
    headingsFont:preset.headings,bodyFont:preset.body,googleFontsUrl:'',
    blocks,updatedAt:'2026-12-25T00:00:00.000Z',version:1,
  };
}

export function buildNativeSitePreviewHtml(id: NativeSitePresetId, brandName?: string, photoUrl?: string) {
  return exportWebsiteHtml(createNativeDemoSite(id,brandName),null,[],{demoMode:true,presetPhotoUrl:photoUrl});
}
