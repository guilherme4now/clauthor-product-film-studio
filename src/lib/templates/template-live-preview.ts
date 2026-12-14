import type { TemplateCatalogItem } from './templates-catalog';
import type { WebsiteTheme } from '@/lib/brand-launch/website';

interface PreviewPalette {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentInk: string;
  badgeBg: string;
  heroGrad: string;
  ctaLabel: string;
  highlights: Array<{ title: string; desc: string }>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function mapTemplateToWebsiteTheme(item: TemplateCatalogItem): WebsiteTheme {
  const haystack = `${item.category} ${item.source_segment} ${item.name} ${item.description_pt_br}`.toLowerCase();
  if (/restaurante|gastronomia|hamburgu|grill|burger|food|café|pizza|bar|padaria|confeitaria/.test(haystack)) {
    return 'burger_grill';
  }
  if (/pet|veterin|cachorro|gato|animal/.test(haystack)) {
    return 'pet_care';
  }
  if (/barbear|barber|masculin|estética|beleza|salão|spa/.test(haystack)) {
    return 'barber_club';
  }
  if (/saúde|clínica|clinic|médic|odonto|health|hospital|terapia|bem-estar|academia|fitness/.test(haystack)) {
    return 'clinic_clean';
  }
  if (/tech|saas|software|startup|app|ia|ai|dev|agência|digital|dashboard|landing|tecnologia/.test(haystack)) {
    return 'tech_bento';
  }
  if (/luxo|luxury|joia|imobili|arquitet|hotel|resort|premium|jurídic|advoc|contab|construç|engenharia/.test(haystack)) {
    return 'dark_luxury';
  }
  if (/artesanal|orgânic|flor|decoração|cafeteria|educaç|curso|escola/.test(haystack)) {
    return 'artisan_warm';
  }
  if (/moda|fashion|editorial|portfólio|portfolio|fotografia|revista|blog|estúdio|criativ/.test(haystack)) {
    return 'editorial';
  }
  return 'modern_bold';
}

function resolvePalette(theme: WebsiteTheme): PreviewPalette {
  switch (theme) {
    case 'burger_grill':
      return {
        bg: '#120d0a',
        surface: '#1d1510',
        text: '#faf5ef',
        muted: '#c8b8a6',
        accent: '#f97316',
        accentInk: '#0c0907',
        badgeBg: 'rgba(249,115,22,0.16)',
        heroGrad: 'radial-gradient(circle at 75% 20%, rgba(249,115,22,0.28), transparent 60%)',
        ctaLabel: 'Fazer pedido agora',
        highlights: [
          { title: 'Cardápio Exclusivo', desc: 'Ingredientes selecionados e preparo artesanal todos os dias.' },
          { title: 'Entrega Rápida', desc: 'Pedido online integrado ao WhatsApp com confirmação imediata.' },
          { title: 'Ambiente Acolhedor', desc: 'Experiência completa para família, amigos e eventos.' },
        ],
      };
    case 'clinic_clean':
      return {
        bg: '#f7fafc',
        surface: '#ffffff',
        text: '#0f172a',
        muted: '#475569',
        accent: '#0ea5e9',
        accentInk: '#ffffff',
        badgeBg: 'rgba(14,165,233,0.12)',
        heroGrad: 'radial-gradient(circle at 80% 15%, rgba(14,165,233,0.18), transparent 55%)',
        ctaLabel: 'Agendar consulta',
        highlights: [
          { title: 'Equipe Especializada', desc: 'Atendimento humanizado com tecnologia moderna e segura.' },
          { title: 'Agendamento Online', desc: 'Horários flexíveis com confirmação rápida pelo WhatsApp.' },
          { title: 'Estrutura Completa', desc: 'Consultórios preparados para oferecer conforto e precisão.' },
        ],
      };
    case 'dark_luxury':
      return {
        bg: '#09090b',
        surface: '#141418',
        text: '#fafafa',
        muted: '#a1a1aa',
        accent: '#d4af37',
        accentInk: '#09090b',
        badgeBg: 'rgba(212,175,55,0.16)',
        heroGrad: 'radial-gradient(circle at 70% 15%, rgba(212,175,55,0.22), transparent 58%)',
        ctaLabel: 'Solicitar atendimento',
        highlights: [
          { title: 'Excelência & Credibilidade', desc: 'Projetos sob medida com alto padrão de execução e acabamento.' },
          { title: 'Consultoria Dedicada', desc: 'Acompanhamento direto do início à entrega final.' },
          { title: 'Resultados Comprovados', desc: 'Portfólio sólido com clientes atendidos em todo o Brasil.' },
        ],
      };
    case 'tech_bento':
      return {
        bg: '#070914',
        surface: '#101528',
        text: '#f8fafc',
        muted: '#94a3b8',
        accent: '#6366f1',
        accentInk: '#ffffff',
        badgeBg: 'rgba(99,102,241,0.18)',
        heroGrad: 'radial-gradient(circle at 75% 20%, rgba(99,102,241,0.3), transparent 58%)',
        ctaLabel: 'Começar agora',
        highlights: [
          { title: 'Alta Performance', desc: 'Arquitetura rápida, responsiva e preparada para escalar.' },
          { title: 'Automação Inteligente', desc: 'Integre formulários, CRM e WhatsApp em poucos cliques.' },
          { title: 'Métricas em Tempo Real', desc: 'Acompanhe leads, conversões e resultados em um só lugar.' },
        ],
      };
    case 'editorial':
      return {
        bg: '#faf8f5',
        surface: '#ffffff',
        text: '#18181b',
        muted: '#52525b',
        accent: '#18181b',
        accentInk: '#ffffff',
        badgeBg: 'rgba(24,24,27,0.08)',
        heroGrad: 'radial-gradient(circle at 80% 20%, rgba(229,72,77,0.12), transparent 55%)',
        ctaLabel: 'Explorar portfólio',
        highlights: [
          { title: 'Direção Criativa', desc: 'Visual editorial limpo que destaca cada projeto e detalhe.' },
          { title: 'Galeria Responsiva', desc: 'Apresentação impecável no desktop, tablet e celular.' },
          { title: 'Contato Direto', desc: 'Converta visitantes em novos clientes com um clique.' },
        ],
      };
    case 'artisan_warm':
      return {
        bg: '#fdf8f3',
        surface: '#ffffff',
        text: '#292018',
        muted: '#6b5b4d',
        accent: '#b45309',
        accentInk: '#ffffff',
        badgeBg: 'rgba(180,83,9,0.12)',
        heroGrad: 'radial-gradient(circle at 78% 18%, rgba(180,83,9,0.16), transparent 55%)',
        ctaLabel: 'Conhecer nossa história',
        highlights: [
          { title: 'Feito com Propósito', desc: 'Cuidado em cada etapa para entregar experiências memoráveis.' },
          { title: 'Atendimento Próximo', desc: 'Relacionamento direto e transparente com cada cliente.' },
          { title: 'Vitrine em Destaque', desc: 'Mostre seus produtos e serviços com identidade autêntica.' },
        ],
      };
    case 'pet_care':
      return {
        bg: '#f5fbf8',
        surface: '#ffffff',
        text: '#0f291e',
        muted: '#4b6b5d',
        accent: '#10b981',
        accentInk: '#ffffff',
        badgeBg: 'rgba(16,185,129,0.14)',
        heroGrad: 'radial-gradient(circle at 80% 15%, rgba(16,185,129,0.2), transparent 55%)',
        ctaLabel: 'Agendar horário',
        highlights: [
          { title: 'Carinho & Segurança', desc: 'Cuidado especializado pensado para o bem-estar do seu pet.' },
          { title: 'Banho, Tosa & Clínica', desc: 'Serviços completos em um ambiente limpo e acolhedor.' },
          { title: 'Agendamento Fácil', desc: 'Reserve pelo WhatsApp sem filas e sem complicação.' },
        ],
      };
    case 'barber_club':
      return {
        bg: '#0c0c0d',
        surface: '#17171a',
        text: '#f4f4f5',
        muted: '#a1a1aa',
        accent: '#e11d48',
        accentInk: '#ffffff',
        badgeBg: 'rgba(225,29,72,0.18)',
        heroGrad: 'radial-gradient(circle at 75% 20%, rgba(225,29,72,0.24), transparent 58%)',
        ctaLabel: 'Reservar horário',
        highlights: [
          { title: 'Estilo & Precisão', desc: 'Profissionais experientes e acabamento impecável.' },
          { title: 'Ambiente Premium', desc: 'Conforto, música e atendimento de alto nível.' },
          { title: 'Agenda Online', desc: 'Escolha o melhor horário direto pelo celular.' },
        ],
      };
    default:
      return {
        bg: '#0b0c10',
        surface: '#151720',
        text: '#ffffff',
        muted: '#a1a1aa',
        accent: '#e5484d',
        accentInk: '#ffffff',
        badgeBg: 'rgba(229,72,77,0.18)',
        heroGrad: 'radial-gradient(circle at 75% 20%, rgba(229,72,77,0.26), transparent 58%)',
        ctaLabel: 'Falar no WhatsApp',
        highlights: [
          { title: 'Foco em Conversão', desc: 'Estrutura moderna pensada para transformar visitas em vendas.' },
          { title: '100% Responsivo', desc: 'Carregamento rápido e visual perfeito em qualquer tela.' },
          { title: 'Pronto para Personalizar', desc: 'Adapte textos, cores, logo e fotos da sua marca em minutos.' },
        ],
      };
  }
}

/**
 * Generates an interactive, self-contained HTML preview of any catalog template
 * tailored to the template's segment/category and the user's brand name.
 */
export function buildTemplateLivePreviewHtml(item: TemplateCatalogItem, brandName?: string): string {
  const theme = mapTemplateToWebsiteTheme(item);
  const p = resolvePalette(theme);
  const title = escapeHtml(brandName?.trim() || item.name);
  const templateLabel = escapeHtml(item.name);
  const category = escapeHtml(item.category);
  const desc = escapeHtml(item.description_pt_br);

  const cardsHtml = p.highlights
    .map(
      (h, i) => `
      <div class="card">
        <span class="num">0${i + 1}</span>
        <h3>${escapeHtml(h.title)}</h3>
        <p>${escapeHtml(h.desc)}</p>
      </div>`,
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title} — ${templateLabel}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Inter,system-ui,-apple-system,sans-serif;background:${p.bg};color:${p.text};line-height:1.55;min-height:100vh}
  a{color:inherit;text-decoration:none}
  .wrap{max-width:1080px;margin:0 auto;padding:0 24px}
  header{position:sticky;top:0;backdrop-filter:blur(12px);border-bottom:1px solid rgba(128,128,128,.16);background:${p.bg}dd;z-index:10}
  .nav{display:flex;align-items:center;justify-content:space-between;height:64px;gap:16px}
  .brand{font-weight:800;font-size:18px;letter-spacing:-.02em;display:flex;align-items:center;gap:10px}
  .dot{width:10px;height:10px;border-radius:999px;background:${p.accent};display:inline-block}
  .links{display:flex;gap:22px;font-size:13px;color:${p.muted}}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:10px 18px;border-radius:999px;font-weight:700;font-size:13px;background:${p.accent};color:${p.accentInk};border:0;cursor:pointer}
  .btn-ghost{background:transparent;color:${p.text};border:1px solid rgba(128,128,128,.3)}
  .hero{padding:72px 0 56px;background:${p.heroGrad}}
  .badge{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;background:${p.badgeBg};color:${p.accent};margin-bottom:18px}
  h1{font-size:clamp(30px,5vw,52px);line-height:1.08;letter-spacing:-.03em;max-width:740px}
  .lead{margin-top:16px;font-size:16px;color:${p.muted};max-width:600px}
  .actions{margin-top:28px;display:flex;flex-wrap:wrap;gap:12px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px;margin-top:44px}
  .card{background:${p.surface};border:1px solid rgba(128,128,128,.18);border-radius:16px;padding:22px}
  .num{font-size:11px;font-weight:800;color:${p.accent};letter-spacing:.12em}
  .card h3{margin-top:8px;font-size:17px}
  .card p{margin-top:8px;font-size:13.5px;color:${p.muted}}
  .cta-band{margin:56px 0;padding:36px;border-radius:20px;background:${p.surface};border:1px solid rgba(128,128,128,.2);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:20px}
  footer{border-top:1px solid rgba(128,128,128,.16);padding:24px 0;font-size:12px;color:${p.muted};display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px}
  @media (max-width:640px){.links{display:none}.hero{padding:44px 0 36px}}
</style>
</head>
<body>
  <header>
    <div class="wrap nav">
      <div class="brand"><span class="dot"></span>${title}</div>
      <nav class="links">
        <a href="#sobre">Sobre</a>
        <a href="#servicos">Diferenciais</a>
        <a href="#contato">Contato</a>
      </nav>
      <a href="#contato" class="btn">${escapeHtml(p.ctaLabel)}</a>
    </div>
  </header>

  <main>
    <section class="hero" id="sobre">
      <div class="wrap">
        <span class="badge">${category} · Modelo ${templateLabel}</span>
        <h1>${title}: presença digital profissional para ${category.toLowerCase()}</h1>
        <p class="lead">${desc}</p>
        <div class="actions">
          <a href="#contato" class="btn">${escapeHtml(p.ctaLabel)}</a>
          <a href="#servicos" class="btn btn-ghost">Ver diferenciais</a>
        </div>

        <div class="grid" id="servicos">
          ${cardsHtml}
        </div>
      </div>
    </section>

    <section class="wrap" id="contato">
      <div class="cta-band">
        <div>
          <h2 style="font-size:22px;margin-bottom:6px">Pronto para colocar ${title} no ar?</h2>
          <p style="font-size:14px;color:${p.muted}">Personalize textos, cores, fotos e publique seu site com domínio próprio.</p>
        </div>
        <button class="btn" type="button">${escapeHtml(p.ctaLabel)}</button>
      </div>
    </section>
  </main>

  <footer>
    <div class="wrap" style="width:100%;display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px">
      <span>© ${new Date().getFullYear()} ${title}. Todos os direitos reservados.</span>
      <span>Modelo ${templateLabel} · ${category}</span>
    </div>
  </footer>
</body>
</html>`;
}
