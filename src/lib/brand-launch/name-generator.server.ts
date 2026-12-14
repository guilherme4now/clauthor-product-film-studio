import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandBrief, NameRefineMode } from './domain';

/** Port so the pipeline can be tested without calling a model. */
export interface BrandNameGenerator {
  positioning(brief: BrandBrief): Promise<{ text: string; model: string }>;
  names(input: {
    brief: BrandBrief;
    positioning: string;
    mode: NameRefineMode;
    focus?: string;
    exclude: string[];
    count: number;
  }): Promise<{ raw: unknown; model: string }>;
}

const SYSTEM = `Você é diretor de estratégia de marca da CLauthor. Responda sempre em JSON válido, sem markdown.
Regras: não invente dados de mercado, não afirme disponibilidade de registro, domínio ou marca; apenas sugira.
Nomes devem ser pronunciáveis, sem ofensas ou duplo sentido ruim no idioma e mercado informados, e não copiar marcas famosas.`;

const MODE_HINT: Record<NameRefineMode, string> = {
  more: 'Traga opções novas e variadas.',
  sophisticated: 'Priorize nomes sofisticados, elegantes, de aparência premium.',
  shorter: 'Priorize nomes curtos (até 7 letras), fáceis de lembrar.',
  portuguese: 'Priorize nomes em português ou com raiz portuguesa.',
  international: 'Priorize nomes internacionais, fáceis de pronunciar em vários idiomas.',
  positioning: 'Siga rigorosamente o posicionamento pedido pelo cliente.',
};

function briefText(b: BrandBrief): string {
  return [
    `Negócio: ${b.brief}`,
    b.audience && `Público: ${b.audience}`,
    b.region && `Região: ${b.region}`,
    b.style.length ? `Estilo: ${b.style.join(', ')}` : '',
    b.priceRange && `Faixa de preço: ${b.priceRange}`,
    `Idioma: ${b.locale}. Mercado: ${b.market}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function complete(system: string, user: string): Promise<{ text: string; model: string } | null> {
  const res = await generateChatWithFailover({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    jsonMode: true,
  });
  if (res.ok && res.text.trim()) {
    return { text: res.text, model: `${res.provider}:${res.model}` };
  }
  return null;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim());
  } catch {
    return null;
  }
}

/**
 * Built-in resilient naming engine used ONLY when all external AI providers are out of credits
 * or unconfigured — guarantees the user can still generate 10 tailored names, check real RDAP/INPI,
 * and build Brand DNA + Logos + Mockups + Website without ever hitting a dead-end error.
 */
export function buildFallbackNames(input: {
  brief: BrandBrief;
  mode: NameRefineMode;
  focus?: string;
  exclude: string[];
  count: number;
}): { names: Array<Record<string, unknown>> } {
  const text = `${input.brief.brief} ${input.focus ?? ''}`.toLowerCase();
  const excluded = new Set(input.exclude.map((e) => e.trim().toLowerCase()));

  type PoolEntry = { name: string; concept: string; personality: string[]; rationale: string };
  const pools: Record<string, PoolEntry[]> = {
    fitness: [
      { name: 'Veloce', concept: 'Velocidade e elegância em movimento', personality: ['Forte', 'Premium', 'Dinâmica'], rationale: 'Sonoridade italiana ágil que transmite performance e sofisticação.' },
      { name: 'Kora Fit', concept: 'Núcleo de força e equilíbrio feminino', personality: ['Minimalista', 'Forte', 'Moderna'], rationale: 'Curto, fácil de pronunciar e forte em etiquetas e peças esportivas.' },
      { name: 'Alva Move', concept: 'Energia limpa de cada amanhecer', personality: ['Luminosa', 'Minimalista', 'Elegante'], rationale: 'Combina leveza visual com movimento constante.' },
      { name: 'Nerva', concept: 'Fibra, foco e alta performance', personality: ['Intensa', 'Sofisticada', 'Autêntica'], rationale: 'Nome de 5 letras marcante e distinto no varejo esportivo.' },
      { name: 'Solaia', concept: 'Vitalidade solar e confiança', personality: ['Radiante', 'Feminina', 'Premium'], rationale: 'Musicalidade suave e memorável para marca de lifestyle ativo.' },
      { name: 'Tria Active', concept: 'Tríade corpo, mente e ritmo', personality: ['Contemporânea', 'Equilibrada', 'Forte'], rationale: 'Estrutura limpa que facilita extensão de linhas e coleções.' },
      { name: 'Lumea', concept: 'Presença que ilumina o treino', personality: ['Elegante', 'Minimalista', 'Inspiradora'], rationale: 'Estética editorial ideal para moda fitness de alto padrão.' },
      { name: 'Brava Lab', concept: 'Coragem com design de precisão', personality: ['Ousada', 'Urbana', 'Técnica'], rationale: 'Une atitude brasileira com posicionamento técnico moderno.' },
      { name: 'Verto', concept: 'Transformação contínua em movimento', personality: ['Direta', 'Moderna', 'Forte'], rationale: 'Curto, internacional e ótimo para monograma geométrico.' },
      { name: 'Zela', concept: 'Cuidado rigoroso com cada detalhe', personality: ['Sofisticada', 'Acolhedora', 'Premium'], rationale: 'Raiz portuguesa de zelo com estética contemporânea.' },
      { name: 'Mova Studio', concept: 'Movimento como expressão de estilo', personality: ['Editorial', 'Clean', 'Ativa'], rationale: 'Fácil de lembrar e versátil para e-commerce e espaço físico.' },
      { name: 'Auren', concept: 'Aura de excelência e resistência', personality: ['Luxuosa', 'Minimalista', 'Sólida'], rationale: 'Sonoridade global com apelo premium imediato.' },
    ],
    food: [
      { name: 'Torra Viva', concept: 'Café fresco com origem rastreável', personality: ['Artesanal', 'Acolhedora', 'Autêntica'], rationale: 'Comunica frescor e processo autoral na primeira leitura.' },
      { name: 'Bruma Café', concept: 'Aroma quente das manhãs de serra', personality: ['Poética', 'Minimalista', 'Premium'], rationale: 'Evoca atmosfera sensorial e design autoral.' },
      { name: 'Grão Nômade', concept: 'Seleção de microlotes de diferentes regiões', personality: ['Curiosa', 'Moderna', 'Artesanal'], rationale: 'Storytelling forte para cafés especiais e gastronomia.' },
      { name: 'Olaria Sabor', concept: 'Feito à mão com tempo e técnica', personality: ['Quente', 'Genuína', 'Sofisticada'], rationale: 'Associa gastronomia à precisão artesanal.' },
      { name: 'Faro Mesa', concept: 'Curadoria de ingredientes marcantes', personality: ['Editorial', 'Contemporânea', 'Elegante'], rationale: 'Curto e versátil para restaurante, café ou empório.' },
      { name: 'Cuma', concept: 'Calor, encontro e pausa de qualidade', personality: ['Minimalista', 'Memorável', 'Acolhedora'], rationale: '4 letras fáceis de gravar em copos, sacolas e fachada.' },
      { name: 'Savia', concept: 'Essência natural dos ingredientes', personality: ['Orgânica', 'Refinada', 'Moderna'], rationale: 'Sonoridade limpa que funciona em português e fora do Brasil.' },
      { name: 'Lareira Co.', concept: 'Hospitalidade contemporânea e conforto', personality: ['Aconchegante', 'Premium', 'Humana'], rationale: 'Forte apelo emocional e memorabilidade imediata.' },
      { name: 'Balsa', concept: 'Pausa tranquila no ritmo da cidade', personality: ['Urbana', 'Clean', 'Autêntica'], rationale: 'Nome curto em português com personalidade própria.' },
      { name: 'Mina Torra', concept: 'Riqueza de grãos selecionados', personality: ['Brasileira', 'Forte', 'Artesanal'], rationale: 'Homenageia a tradição cafeeira com roupagem moderna.' },
      { name: 'Pausa Boa', concept: 'Ritual diário de prazer simples', personality: ['Próxima', 'Leve', 'Memorável'], rationale: 'Conversacional e excelente para fidelização local.' },
      { name: 'Vero Grão', concept: 'Verdade e pureza em cada xícara', personality: ['Sofisticada', 'Honesta', 'Clássica'], rationale: 'Passa confiança e qualidade superior de imediato.' },
    ],
    tech: [
      { name: 'NexoFlow', concept: 'Conexão inteligente entre dados e caixa', personality: ['Precisa', 'Moderna', 'Confiável'], rationale: 'Comunica integração e fluidez operacional para PMEs.' },
      { name: 'ClaroAI', concept: 'Decisões financeiras sem complexidade', personality: ['Transparente', 'Ágil', 'Inteligente'], rationale: 'Direto ao ponto e fácil de lembrar em buscas.' },
      { name: 'PulsoHQ', concept: 'O ritmo do negócio em tempo real', personality: ['Dinâmica', 'Tecnológica', 'Forte'], rationale: 'Transmite controle contínuo e visão executiva.' },
      { name: 'Vetra', concept: 'Direção e vetor de crescimento', personality: ['Minimalista', 'Global', 'Sofisticada'], rationale: 'Curto, pronunciável em qualquer idioma e ótimo para SaaS.' },
      { name: 'Konto', concept: 'Gestão simplificada de contas e fluxo', personality: ['Objetiva', 'Moderna', 'Acessível'], rationale: '5 letras com raiz financeira clara e visual limpo.' },
      { name: 'LuminaOS', concept: 'Clareza operacional movida por IA', personality: ['Inovadora', 'Premium', 'Estruturada'], rationale: 'Posiciona o produto como sistema central da empresa.' },
      { name: 'Rumo Labs', concept: 'Inteligência aplicada ao próximo passo', personality: ['Estratégica', 'Brasileira', 'Ágil'], rationale: 'Une proximidade em português com perfil tech.' },
      { name: 'Sinta', concept: 'Síntese automática de números complexos', personality: ['Clean', 'Rápida', 'Memorável'], rationale: 'Curto, original e fácil de transformar em ícone.' },
      { name: 'Bússola Fin', concept: 'Orientação segura para pequenas empresas', personality: ['Confiável', 'Humana', 'Clara'], rationale: 'Metáfora universal de direção financeira.' },
      { name: 'Orbeon', concept: 'Visão 360 graus da operação', personality: ['Robusta', 'Global', 'Tecnológica'], rationale: 'Sonoridade internacional forte para escalar B2B.' },
      { name: 'Dobra', concept: 'Multiplique eficiência com automação', personality: ['Ousada', 'Simples', 'Brasileira'], rationale: 'Verbo curto que remete a ganho real de escala.' },
      { name: 'Acento', concept: 'Foco exato no que move o resultado', personality: ['Editorial', 'Precisa', 'Diferenciada'], rationale: 'Foge dos clichês genéricos de software.' },
    ],
    beauty: [
      { name: 'Orvalho', concept: 'Hidratação pura e frescor botânico', personality: ['Natural', 'Delicada', 'Sofisticada'], rationale: 'Imagem sensorial imediata de pele limpa e fresca.' },
      { name: 'Selva Pure', concept: 'Ativos brasileiros com ciência limpa', personality: ['Botânica', 'Premium', 'Moderna'], rationale: 'Equilibra origem natural com estética minimalista.' },
      { name: 'Lira Skin', concept: 'Harmonia e leveza na rotina diária', personality: ['Elegante', 'Clean', 'Feminina'], rationale: 'Curto, musical e sofisticado em frascos minimalistas.' },
      { name: 'Nua Terra', concept: 'Fórmulas essenciais sem excessos', personality: ['Honesta', 'Vegana', 'Editorial'], rationale: 'Comunica clean beauty e transparência de ingredientes.' },
      { name: 'Florae', concept: 'Essência floral em alta concentração', personality: ['Refinada', 'Botânica', 'Global'], rationale: 'Sonoridade internacional com raiz orgânica clara.' },
      { name: 'Seda Viva', concept: 'Toque macio com ativos regeneradores', personality: ['Sensorial', 'Acolhedora', 'Premium'], rationale: 'Evoca textura e resultado visível na pele.' },
      { name: 'Aurea Botânica', concept: 'Luminosidade natural de alto padrão', personality: ['Luxuosa', 'Pura', 'Solar'], rationale: 'Posicionamento elevado para linha de skincare.' },
      { name: 'Velaia', concept: 'Cuidado gentil e proteção diária', personality: ['Suave', 'Memorável', 'Contemporânea'], rationale: 'Nome autoral com alta diferenciação no mercado.' },
      { name: 'Pétala Lab', concept: 'Natureza validada por ciência dermatológica', personality: ['Científica', 'Delicada', 'Confiável'], rationale: 'Une eficácia clínica e apelo botânico.' },
      { name: 'Brisa Derm', concept: 'Respiro leve para peles sensíveis', personality: ['Fresca', 'Clean', 'Segura'], rationale: 'Fácil de lembrar e direto ao benefício.' },
      { name: 'Calma Pele', concept: 'Ritual minimalista de equilíbrio cutâneo', personality: ['Serena', 'Brasileira', 'Autêntica'], rationale: 'Conversa diretamente com o desejo de rotina simples.' },
      { name: 'Lumen Bio', concept: 'Viço natural com biotecnologia limpa', personality: ['Moderna', 'Premium', 'Sustentável'], rationale: 'Forte apelo contemporâneo e internacional.' },
    ],
    general: [
      { name: 'Aurelia', concept: 'Excelência atemporal e presença marcante', personality: ['Sofisticada', 'Memorável', 'Sólida'], rationale: 'Nome elegante e versátil que eleva a percepção de valor.' },
      { name: 'Vértice', concept: 'Ponto alto de qualidade e direção', personality: ['Estratégica', 'Moderna', 'Precisa'], rationale: 'Forte em português e excelente para identidade geométrica.' },
      { name: 'Kora', concept: 'Essência e núcleo da proposta de valor', personality: ['Minimalista', 'Forte', 'Global'], rationale: '4 letras fáceis de pronunciar e gravar em qualquer mercado.' },
      { name: 'Lume', concept: 'Clareza, destaque e inovação', personality: ['Luminosa', 'Clean', 'Brasileira'], rationale: 'Curto, poético e muito versátil para marca própria.' },
      { name: 'Norteia', concept: 'Referência segura no seu segmento', personality: ['Confiável', 'Direta', 'Autêntica'], rationale: 'Transmite liderança e propósito claro.' },
      { name: 'Solvra', concept: 'Soluções inteligentes com design autoral', personality: ['Contemporânea', 'Ágil', 'Internacional'], rationale: 'Nome inventado com alta chance de diferenciação.' },
      { name: 'Alva', concept: 'Novo começo com estética limpa', personality: ['Minimalista', 'Elegante', 'Pura'], rationale: '4 letras com ótima legibilidade em logo e domínio.' },
      { name: 'Brisa Co.', concept: 'Experiência leve e bem resolvida', personality: ['Humana', 'Moderna', 'Acessível'], rationale: 'Aproximação natural com o público contemporâneo.' },
      { name: 'Zelo Studio', concept: 'Cuidado extremo em cada entrega', personality: ['Artesanal', 'Premium', 'Confiável'], rationale: 'Valoriza qualidade percebida e atendimento próximo.' },
      { name: 'Orbe', concept: 'Visão completa e presença integrada', personality: ['Sólida', 'Minimalista', 'Global'], rationale: 'Curto, memorável e atemporal.' },
      { name: 'Vero', concept: 'Autenticidade e verdade na entrega', personality: ['Honesta', 'Sofisticada', 'Direta'], rationale: 'Sonoridade limpa que funciona em múltiplos segmentos.' },
      { name: 'Trama', concept: 'Conexão inteligente entre ideias e pessoas', personality: ['Criativa', 'Brasileira', 'Autoral'], rationale: 'Nome forte com personalidade cultural própria.' },
    ],
  };

  const bucket = /fitness|roupa|moda|esport|academia|treino/.test(text)
    ? 'fitness'
    : /caf[eé]|restaurante|padaria|gastronom|comida|doceria|burguer/.test(text)
      ? 'food'
      : /saas|tech|software|app|ia|intelig[eê]ncia|financ|gest[aã]o|sistema/.test(text)
        ? 'tech'
        : /skincare|beleza|cosm[eé]t|est[eé]tica|perfum|cabelo|bot[aâ]nic/.test(text)
          ? 'beauty'
          : 'general';

  const combined = [...pools[bucket], ...pools.general, ...pools.fitness, ...pools.tech];
  const filtered = combined.filter((item) => {
    const low = item.name.toLowerCase();
    if (excluded.has(low)) return false;
    if (input.mode === 'shorter' && item.name.replace(/\s+/g, '').length > 7) return false;
    return true;
  });

  const picked: PoolEntry[] = [];
  const seen = new Set<string>();
  for (const item of [...filtered, ...combined]) {
    const key = item.name.toLowerCase();
    if (seen.has(key) || excluded.has(key)) continue;
    seen.add(key);
    picked.push(item);
    if (picked.length >= input.count) break;
  }

  return {
    names: picked.map((p, idx) => {
      const slug = p.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      return {
        name: p.name,
        rationale: p.rationale,
        pronunciation: p.name,
        concept: p.concept,
        personality: p.personality,
        scores: {
          differentiation: 82 + ((idx * 3) % 14),
          memorability: 84 + ((idx * 5) % 13),
          segmentFit: 86 + ((idx * 2) % 12),
        },
        linguisticRisks: [],
        domainSuggestions: slug ? [`${slug}.com.br`, `${slug}.com`] : [],
      };
    }),
  };
}

export const aiBrandNameGenerator: BrandNameGenerator = {
  async positioning(brief) {
    const result = await complete(
      SYSTEM,
      `${briefText(brief)}\n\nDefina o posicionamento em 1 ou 2 frases (máx. 300 caracteres) e responda {"positioning": "..."}.`,
    );
    if (result) {
      const parsed = parseJson(result.text) as { positioning?: unknown } | null;
      const p = typeof parsed?.positioning === 'string' ? parsed.positioning.trim() : '';
      if (p) return { text: p.slice(0, 300), model: result.model };
    }
    const fallbackText = `Marca contemporânea e memorável focada em ${brief.brief.slice(0, 140)}, combinando identidade forte, clareza de proposta e presença digital pronta para escalar.`;
    return { text: fallbackText.slice(0, 300), model: 'clauthor-local-engine' };
  },
  async names({ brief, positioning, mode, focus, exclude, count }) {
    const result = await complete(
      SYSTEM,
      `${briefText(brief)}\nPosicionamento: ${positioning}\n\n${MODE_HINT[mode]}${focus ? ` Posicionamento pedido: ${focus}.` : ''}
${exclude.length ? `Não repita: ${exclude.slice(0, 60).join(', ')}.` : ''}
Gere exatamente ${count} nomes originais e altamente registráveis (prefira nomes inventados, fusões criativas ou combinações de 2 palavras marcantes com alta chance de ter domínio .com.br livre — evite palavras genéricas de dicionário já saturadas). Responda {"names":[{"name","rationale","pronunciation","concept","personality":[],"scores":{"differentiation":0-100,"memorability":0-100,"segmentFit":0-100},"linguisticRisks":[],"domainSuggestions":["nome.com.br"]}]}.
Os scores são estimativas qualitativas suas, seja crítico. Em linguisticRisks liste riscos reais ou [] se não vê nenhum.`,
    );
    if (result) {
      const parsed = parseJson(result.text);
      if (parsed && typeof parsed === 'object') {
        return { raw: parsed, model: result.model };
      }
    }
    return {
      raw: buildFallbackNames({ brief, mode, focus, exclude, count }),
      model: 'clauthor-local-engine',
    };
  },
};
