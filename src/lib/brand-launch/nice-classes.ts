/**
 * Maps a business brief (Portuguese/English/Spanish) to likely Nice Classification (NCL) classes
 * used by INPI for trademark preliminary searches. Pure, deterministic, no I/O.
 */

export type NiceClassInfo = {
  code: number;
  label: string;
};

export const NICE_CLASS_LABELS: Record<number, string> = {
  3: 'Cosméticos, perfumaria e higiene',
  5: 'Farmacêuticos e suplementos',
  9: 'Software, apps e eletrônicos',
  14: 'Joias e relógios',
  18: 'Bolsas, malas e artigos de couro',
  25: 'Vestuário, calçados e moda',
  29: 'Alimentos (laticínios, carnes, conservas)',
  30: 'Café, doces, padaria e confeitaria',
  32: 'Bebidas não alcoólicas e cervejas',
  33: 'Vinhos e destilados',
  35: 'Comércio, varejo, marketing e gestão',
  36: 'Finanças, seguros e imóveis',
  37: 'Construção e reparos',
  41: 'Educação, cursos, eventos e esportes',
  42: 'Tecnologia, SaaS, design e engenharia',
  43: 'Restaurantes, bares e hotelaria',
  44: 'Saúde, estética, clínicas e pet care',
  45: 'Serviços jurídicos e segurança',
};

const RULES: Array<{ keywords: RegExp; classes: number[] }> = [
  { keywords: /\b(roupa|roupas|moda|fitness|vestuario|camiseta|tenis|calcado|lingerie|fashion|apparel)\b/, classes: [25, 35] },
  { keywords: /\b(cosmetic|perfum|skincare|maquiagem|beleza|shampoo|creme|beauty)\b/, classes: [3, 35] },
  { keywords: /\b(suplemento|whey|vitamina|farmac|medicament|saude natural)\b/, classes: [5, 35] },
  { keywords: /\b(software|saas|aplicativo|app|ia\b|inteligencia artificial|plataforma digital|tech|tecnologia|sistema)\b/, classes: [9, 42] },
  { keywords: /\b(joia|anel|colar|relogio|bijuteria|semijoia)\b/, classes: [14, 35] },
  { keywords: /\b(bolsa|mochila|carteira|couro|mala)\b/, classes: [18, 35] },
  { keywords: /\b(cafe|padaria|confeitaria|chocolate|doce|bolo|biscoito|alimento|comida|gastronomia)\b/, classes: [30, 43] },
  { keywords: /\b(restaurante|hamburgueria|pizzaria|bar|bistro|hotel|pousada|delivery)\b/, classes: [43] },
  { keywords: /\b(cerveja|refrigerante|suco|agua|energetico|bebida)\b/, classes: [32] },
  { keywords: /\b(vinho|gin|cachaca|whisky|destilado)\b/, classes: [33] },
  { keywords: /\b(banco|fintech|credito|seguro|investimento|imobiliaria|corretora|financ)\b/, classes: [36] },
  { keywords: /\b(construtora|engenharia civil|obra|reforma|arquitetura)\b/, classes: [37, 42] },
  { keywords: /\b(curso|escola|academia|treinamento|educacao|mentoria|evento|podcast|esporte)\b/, classes: [41] },
  { keywords: /\b(clinica|medico|odontolog|dentista|estetica|psicolog|veterinari|pet\s?shop|hospital)\b/, classes: [44] },
  { keywords: /\b(advocacia|juridic|direito|seguranca)\b/, classes: [45] },
  { keywords: /\b(agencia|marketing|publicidade|consultoria|loja|ecommerce|e-commerce|varejo)\b/, classes: [35] },
];

export function inferNiceClassesFromBrief(text: string): number[] {
  const norm = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const found = new Set<number>();
  for (const rule of RULES) {
    if (rule.keywords.test(norm)) {
      for (const c of rule.classes) found.add(c);
    }
  }
  if (found.size === 0) found.add(35);
  return [...found].sort((a, b) => a - b);
}

export function describeNiceClasses(codes: number[]): NiceClassInfo[] {
  return codes.map((code) => ({
    code,
    label: NICE_CLASS_LABELS[code] ?? `Classe Nice ${code}`,
  }));
}
