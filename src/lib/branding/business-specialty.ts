import { brandBriefSchema, type BrandBrief } from '@/lib/brand-launch/domain';
import { BRANDING_CATALOG_ENTRIES } from './segment-catalog';
import { BRANDING_SEGMENT_PROFILES, detectSegmentFromFilenameOrText, findExactBrandingSegment, type BrandingSegmentId } from './segment-intelligence';

export type SpecialtyOption = { label: string; segmentId?: BrandingSegmentId };
const option = (label: string, segmentId?: BrandingSegmentId): SpecialtyOption => ({ label, segmentId });
const CUISINES: SpecialtyOption[] = [
  option('Árabe / libanesa', 'restaurante-arabe'), option('Sushi / japonesa', 'sushi'),
  option('Italiana', 'restaurante-italiano'), option('Brasileira / regional', 'restaurante-brasileiro'),
  option('Mexicana', 'restaurante-mexicano'), option('Vegetariana / vegana', 'restaurante-vegetal'),
  option('Indiana', 'restaurante-indiano'), option('Tailandesa', 'restaurante-tailandes'),
  option('Hamburgueria', 'hamburgueria'), option('Pizzaria', 'pizzaria'),
  option('Café especial', 'cafeteria'), option('Churrascaria', 'churrascaria'),
];
const SPECIALTIES: Partial<Record<BrandingSegmentId, SpecialtyOption[]>> = {
  restaurante: CUISINES,
  'restaurante-arabe': [option('Cozinha libanesa'), option('Cozinha síria'), option('Esfiharia'), option('Mezze e pratos tradicionais'), option('Cozinha árabe contemporânea')],
  sushi: [option('Omakase'), option('Sushi e sashimi'), option('Rodízio japonês'), option('Delivery japonês'), option('Izakaya')],
  cafeteria: [option('Café especial e torra própria'), option('Brunch'), option('Café e confeitaria'), option('Coffee to go')],
  moda: [option('Moda fitness', 'moda-fitness'), option('Moda praia', 'moda-praia'), option('Streetwear', 'streetwear'), option('Alfaiataria'), option('Moda masculina', 'moda-masculina'), option('Moda infantil', 'moda-infantil')],
  'moda-fitness': [option('Moda feminina fitness'), option('Moda masculina fitness'), option('Activewear premium'), option('Athleisure'), option('Moda inclusiva')],
  clinica: [option('Odontologia', 'odontologia'), option('Dermatologia', 'dermatologia'), option('Psicologia', 'psicologia'), option('Fisioterapia', 'fisioterapia'), option('Clínica de estética', 'estetica'), option('Clínica multidisciplinar')],
  imobiliaria: [option('Imóveis de alto padrão'), option('Lançamentos'), option('Locação residencial'), option('Imóveis comerciais'), option('Imóveis rurais')],
  pet: [option('Pet shop'), option('Banho e tosa'), option('Veterinária', 'veterinaria'), option('Alimentação pet'), option('Acessórios pet')],
  cosmeticos: [option('Skincare facial'), option('Cosméticos capilares'), option('Dermocosméticos'), option('Beleza botânica'), option('Cuidados corporais')],
  tech: [option('SaaS', 'saas'), option('Inteligência artificial', 'inteligencia-artificial'), option('Aplicativo', 'aplicativo'), option('Cibersegurança', 'ciberseguranca'), option('Automação empresarial')],
  saas: [option('Gestão financeira'), option('Gestão de equipes'), option('CRM e vendas'), option('Automação com IA'), option('Gestão para restaurantes')],
  barbearia: [option('Barbearia clássica'), option('Barbearia premium'), option('Cortes modernos'), option('Barba e grooming')],
  academia: [option('Musculação'), option('Cross training', 'cross-training'), option('Pilates', 'pilates'), option('Treinamento funcional'), option('Personal trainer', 'personal')],
};

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const catalogGroup = (id: BrandingSegmentId) => BRANDING_CATALOG_ENTRIES.find(x => x.entry[0] === id)?.group;

export function getBusinessSpecialtyOptions(segmentId: BrandingSegmentId): SpecialtyOption[] {
  const custom = SPECIALTIES[segmentId];
  if (custom) return custom;
  return BRANDING_SEGMENT_PROFILES[segmentId].defaultServices
    .map(service => service.title)
    .filter(title => !/^(contato|atendimento|agenda|agendamentos?|orçamento[s]?|informações|localização|reservas|pedidos|loja|visitas|opções)$/i.test(title.trim()))
    .slice(0, 5).map(title => option(title));
}

/** Only remap a selected broad segment when the specialty is a known related category.
 * Free text always survives unchanged, even when it is not in the taxonomy. */
export function resolveBusinessSpecialtySegment(base: BrandingSegmentId | null, specialty: string): BrandingSegmentId | null {
  if (!specialty.trim()) return base;
  const explicit = base ? getBusinessSpecialtyOptions(base).find(item => fold(item.label) === fold(specialty))?.segmentId : undefined;
  if (explicit) return explicit;
  const detected = findExactBrandingSegment(specialty) ?? detectSegmentFromFilenameOrText(specialty);
  if (!base) return detected;
  // Specific suggestions can move within the same category only; stray words in a custom
  // specialty must not turn a software for restaurants into a food business.
  if (detected && detected !== base && catalogGroup(base) === catalogGroup(detected) && SPECIALTIES[base]?.some(item => item.segmentId === detected)) return detected;
  return base;
}

export function buildBusinessSpecialtyBrief(input: {
  segmentId: BrandingSegmentId | null; specialty: string; description: string;
  differential?: string; audience?: string;
}): BrandBrief {
  let specialty = input.specialty.trim();
  const description = input.description.trim();
  const differential = input.differential?.trim() ?? '';
  const segmentId = resolveBusinessSpecialtySegment(input.segmentId, specialty || description);
  const segment = segmentId ? BRANDING_SEGMENT_PROFILES[segmentId].label : undefined;
  if (!specialty && segmentId && segmentId !== input.segmentId && segment) specialty = segment;
  const brief = [
    segment && `Segmento: ${segment}.`,
    specialty && `Especialidade: ${specialty}.`,
    description && `Negócio: ${description}.`,
    differential && `Diferencial: ${differential}.`,
  ].filter(Boolean).join(' ');
  return brandBriefSchema.parse({ brief, segment, specialty, differential, audience: input.audience?.trim() });
}
