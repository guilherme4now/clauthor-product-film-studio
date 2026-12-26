import type { WebsiteTheme } from './website';
import type { BrandingSegmentId } from '@/lib/branding/segment-intelligence';

/** Original editable site designs; external ZIP archives remain a separate library. */
export const NATIVE_SITE_PRESET_IDS = [
  'brasa', 'vertice', 'aureva', 'lunera', 'navalha', 'patuzu', 'nexori', 'velluna',
] as const;
export type NativeSitePresetId = (typeof NATIVE_SITE_PRESET_IDS)[number];
export const NATIVE_SITE_PHOTO_GRID = '/brand-references/site-templates/editorial-photos.webp';

export type NativeSitePreset = {
  id: NativeSitePresetId; name: string; segment: BrandingSegmentId; label: string;
  theme: WebsiteTheme; headline: string; description: string; cta: string; secondary: string;
  sectionTitle: string; services: readonly [string, string, string];
  accent: string; headings: string; body: string; tile: readonly [number, number];
  photoAlt: string; style: 'split' | 'editorial' | 'immersive' | 'center';
};
export const NATIVE_SITE_PRESETS: readonly NativeSitePreset[] = [
  { id:'brasa', name:'Brasa 27', segment:'restaurante', label:'Restaurantes', theme:'burger_grill',
    headline:'A brasa é só o começo.', description:'Uma cozinha de fogo, ingredientes da estação e encontros que ficam na memória.',
    cta:'Explorar cardápio', secondary:'Conheça a casa', sectionTitle:'Uma experiência à mesa', services:['Cardápio','Reservas','Eventos'],
    accent:'#D9A56B', headings:'Georgia', body:'Arial', tile:[0,0], photoAlt:'Prato gastronômico preparado na brasa', style:'immersive' },
  { id:'vertice', name:'Vértice Morada', segment:'imobiliaria', label:'Imobiliárias', theme:'dark_luxury',
    headline:'Espaços à altura da sua vida.', description:'Uma curadoria de imóveis e projetos para quem valoriza arquitetura, localização e qualidade de vida.',
    cta:'Conhecer imóveis', secondary:'Falar com a equipe', sectionTitle:'Encontre o espaço certo', services:['Imóveis à venda','Locação','Consultoria'],
    accent:'#A7AA91', headings:'Georgia', body:'Arial', tile:[1,0], photoAlt:'Arquitetura residencial contemporânea', style:'editorial' },
  { id:'aureva', name:'Aureva', segment:'clinica', label:'Clínicas', theme:'clinic_clean',
    headline:'Cuidado que acolhe.', description:'Um espaço de saúde pensado para escutar, orientar e cuidar em cada etapa da sua jornada.',
    cta:'Conhecer atendimento', secondary:'Sobre a clínica', sectionTitle:'Cuidados e especialidades', services:['Consultas','Especialidades','Agendamentos'],
    accent:'#35675B', headings:'Georgia', body:'Arial', tile:[2,0], photoAlt:'Recepção de clínica em tons naturais', style:'split' },
  { id:'lunera', name:'Lunera', segment:'moda', label:'Moda', theme:'editorial',
    headline:'Vista o que faz sentido.', description:'Formas essenciais, texturas e uma maneira mais autêntica de vestir o cotidiano.',
    cta:'Explorar coleção', secondary:'Nossa história', sectionTitle:'Descubra as coleções', services:['Coleção atual','Essenciais','Novidades'],
    accent:'#5A3B33', headings:'Georgia', body:'Arial', tile:[3,0], photoAlt:'Editorial de moda contemporânea', style:'immersive' },
  { id:'navalha', name:'Navalha 08', segment:'barbearia', label:'Barbearias', theme:'barber_club',
    headline:'O seu estilo. Sem atalhos.', description:'Corte, barba e uma experiência de barbearia com identidade própria.',
    cta:'Ver serviços', secondary:'Conheça o espaço', sectionTitle:'Corte & cuidado', services:['Corte','Barba','Combo'],
    accent:'#C8A16F', headings:'Georgia', body:'Arial', tile:[0,1], photoAlt:'Interior de barbearia com couro e madeira', style:'split' },
  { id:'patuzu', name:'Patuzu', segment:'pet', label:'Pets', theme:'pet_care',
    headline:'Amor em quatro patas.', description:'Um universo de cuidado, diversão e bem-estar para os melhores companheiros.',
    cta:'Conhecer serviços', secondary:'Sobre a Patuzu', sectionTitle:'Tudo para o seu pet', services:['Cuidados','Produtos','Agendamentos'],
    accent:'#146C62', headings:'Arial', body:'Arial', tile:[1,1], photoAlt:'Cachorro e gato juntos', style:'split' },
  { id:'nexori', name:'Nexori', segment:'tech', label:'Tecnologia', theme:'tech_bento',
    headline:'Tecnologia para avançar.', description:'Transforme processos complexos em experiências digitais claras e conectadas.',
    cta:'Conhecer soluções', secondary:'Como funciona', sectionTitle:'Recursos que conectam', services:['Automação','Integrações','Demonstração'],
    accent:'#A8B2FF', headings:'Arial', body:'Arial', tile:[2,1], photoAlt:'Estação de trabalho com interface digital', style:'center' },
  { id:'velluna', name:'Velluna', segment:'produtos', label:'Produtos', theme:'artisan_warm',
    headline:'Essencial em cada detalhe.', description:'Objetos e produtos pensados para fazer parte dos pequenos rituais do dia.',
    cta:'Explorar produtos', secondary:'Conheça a marca', sectionTitle:'Descubra a linha', services:['Coleções','Produtos','Atendimento'],
    accent:'#626B48', headings:'Georgia', body:'Arial', tile:[3,1], photoAlt:'Produtos minimalistas em pedra natural', style:'editorial' },
];

export function getNativeSitePreset(id?: string | null): NativeSitePreset | undefined {
  return NATIVE_SITE_PRESETS.find(preset => preset.id === id);
}

export function defaultNativeSitePreset(segment?: string) {
  return NATIVE_SITE_PRESETS.find(preset => preset.segment === segment);
}
