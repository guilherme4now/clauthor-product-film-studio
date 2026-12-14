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
  const isLight = p.bg.startsWith('#f');
  const borderCol = isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.1)';
  const glassBg = isLight ? 'rgba(255,255,255,0.78)' : 'rgba(12,13,18,0.72)';

  const bentoCardsHtml = p.highlights
    .map(
      (h, i) => `
      <div class="bento-card ${i === 0 ? 'bento-wide' : ''}">
        <div class="bento-top">
          <span class="pill-num">0${i + 1}</span>
          <span class="spark">✦</span>
        </div>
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
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html{scroll-behavior:smooth}
  body{font-family:'Inter',system-ui,-apple-system,sans-serif;background:${p.bg};color:${p.text};line-height:1.6;min-height:100vh;overflow-x:hidden}
  h1,h2,h3,.brand{font-family:'Sora',system-ui,sans-serif;letter-spacing:-.03em}
  a{color:inherit;text-decoration:none}
  .wrap{max-width:1120px;margin:0 auto;padding:0 24px}

  /* Floating Glass Navbar */
  .nav-outer{position:sticky;top:14px;z-index:20;padding:0 16px}
  header{max-width:1080px;margin:0 auto;background:${glassBg};backdrop-filter:blur(18px);border:1px solid ${borderCol};border-radius:999px;padding:10px 18px;display:flex;align-items:center;justify-content:space-between;gap:16px;box-shadow:0 14px 40px rgba(0,0,0,0.16)}
  .brand{font-weight:800;font-size:16px;display:flex;align-items:center;gap:9px}
  .brand-mark{width:28px;height:28px;border-radius:9px;background:${p.accent};color:${p.accentInk};display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:13px}
  .links{display:flex;gap:22px;font-size:13px;font-weight:500;color:${p.muted}}
  .links a:hover{color:${p.text}}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 20px;border-radius:999px;font-weight:700;font-size:13px;background:${p.accent};color:${p.accentInk};border:0;cursor:pointer;transition:transform .18s ease,opacity .18s ease;box-shadow:0 10px 24px ${p.accent}33}
  .btn:hover{transform:translateY(-1px);opacity:.94}
  .btn-ghost{background:transparent;color:${p.text};border:1px solid ${borderCol};box-shadow:none}
  .btn-ghost:hover{background:${p.surface}}

  /* Asymmetric Modern Hero */
  .hero{position:relative;padding:64px 0 48px;background:${p.heroGrad}}
  .hero-grid{display:grid;grid-template-columns:1.25fr 0.9fr;gap:36px;align-items:center}
  .badge{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:700;background:${p.badgeBg};color:${p.accent};border:1px solid ${p.accent}33;margin-bottom:20px}
  h1{font-size:clamp(32px,4.6vw,54px);line-height:1.06;font-weight:800}
  .lead{margin-top:18px;font-size:16px;color:${p.muted};max-width:560px}
  .actions{margin-top:28px;display:flex;flex-wrap:wrap;gap:12px}
  .trust-row{margin-top:30px;display:flex;flex-wrap:wrap;gap:22px;font-size:12.5px;color:${p.muted}}
  .trust-row strong{color:${p.text};font-size:15px;display:block}

  /* Hero Visual Showcase Card */
  .showcase{position:relative;border-radius:26px;padding:24px;background:${p.surface};border:1px solid ${borderCol};box-shadow:0 24px 60px rgba(0,0,0,0.22);overflow:hidden}
  .showcase::before{content:'';position:absolute;inset:-40% -20% auto auto;width:240px;height:240px;border-radius:999px;background:${p.accent}28;filter:blur(40px);pointer-events:none}
  .showcase-top{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:${p.muted};margin-bottom:18px}
  .live-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(16,185,129,0.14);color:#10b981;font-weight:700;font-size:11px}
  .live-dot{width:7px;height:7px;border-radius:999px;background:#10b981}
  .metric-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .metric-box{padding:16px;border-radius:16px;background:${p.bg};border:1px solid ${borderCol}}
  .metric-box small{font-size:11px;color:${p.muted}}
  .metric-box strong{display:block;font-size:24px;margin-top:4px;font-family:'Sora',sans-serif;color:${p.accent}}
  .mini-bars{margin-top:16px;display:flex;align-items:flex-end;gap:8px;height:74px;padding:12px;border-radius:16px;background:${p.bg};border:1px solid ${borderCol}}
  .bar{flex:1;border-radius:6px 6px 2px 2px;background:${p.accent}44}
  .bar.hot{background:${p.accent}}

  /* Bento Section */
  .section{padding:52px 0}
  .sec-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:28px}
  .sec-kicker{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.14em;color:${p.accent}}
  .sec-head h2{font-size:clamp(24px,3.2vw,36px);margin-top:6px}
  .bento{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .bento-card{background:${p.surface};border:1px solid ${borderCol};border-radius:22px;padding:26px;transition:transform .2s ease,border-color .2s ease}
  .bento-card:hover{transform:translateY(-3px);border-color:${p.accent}66}
  .bento-wide{grid-column:span 2;background:linear-gradient(135deg,${p.surface},${p.accent}14)}
  .bento-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
  .pill-num{font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;background:${p.badgeBg};color:${p.accent}}
  .spark{color:${p.accent};font-size:14px}
  .bento-card h3{font-size:19px;margin-bottom:8px}
  .bento-card p{font-size:14px;color:${p.muted}}

  /* Testimonials */
  .quotes{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
  .quote{background:${p.surface};border:1px solid ${borderCol};border-radius:20px;padding:22px}
  .stars{color:#f59e0b;font-size:13px;letter-spacing:2px;margin-bottom:10px}
  .quote p{font-size:13.5px;color:${p.text}}
  .quote footer{margin-top:14px;padding:0;border:0;font-size:12px;color:${p.muted}}

  /* FAQ Accordion */
  .faq{display:grid;gap:10px;max-width:780px}
  details{background:${p.surface};border:1px solid ${borderCol};border-radius:16px;padding:16px 20px}
  summary{cursor:pointer;font-weight:700;font-size:14px;list-style:none;display:flex;justify-content:space-between;align-items:center}
  details p{margin-top:10px;font-size:13.5px;color:${p.muted}}

  /* CTA Band */
  .cta-band{margin:24px 0 48px;padding:42px;border-radius:28px;background:linear-gradient(135deg,${p.surface},${p.accent}22);border:1px solid ${p.accent}44;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:24px}
  .cta-band h2{font-size:clamp(22px,3vw,32px);max-width:540px}
  .site-footer{border-top:1px solid ${borderCol};padding:26px 0 40px;font-size:12px;color:${p.muted}}
  .wa-float{position:fixed;right:18px;bottom:18px;z-index:30;padding:12px 18px;border-radius:999px;background:#10b981;color:#fff;font-weight:700;font-size:12.5px;box-shadow:0 12px 28px rgba(16,185,129,0.35)}

  @media (max-width:820px){
    .hero-grid{grid-template-columns:1fr}
    .bento{grid-template-columns:1fr}
    .bento-wide{grid-column:span 1}
    .links{display:none}
    .cta-band{padding:28px}
  }
</style>
</head>
<body>
  <div class="nav-outer">
    <header>
      <div class="brand">
        <span class="brand-mark">${title.slice(0, 1).toUpperCase()}</span>
        <span>${title}</span>
      </div>
      <nav class="links">
        <a href="#diferenciais">Diferenciais</a>
        <a href="#depoimentos">Clientes</a>
        <a href="#faq">Dúvidas</a>
      </nav>
      <a href="#contato" class="btn">${escapeHtml(p.ctaLabel)}</a>
    </header>
  </div>

  <main>
    <section class="hero">
      <div class="wrap hero-grid">
        <div>
          <span class="badge">✦ ${category} · Padrão Premium</span>
          <h1>${title}: experiência moderna e memorável em ${category.toLowerCase()}</h1>
          <p class="lead">${desc}</p>
          <div class="actions">
            <a href="#contato" class="btn">${escapeHtml(p.ctaLabel)} →</a>
            <a href="#diferenciais" class="btn btn-ghost">Explorar soluções</a>
          </div>
          <div class="trust-row">
            <div><strong>+500</strong>Clientes atendidos</div>
            <div><strong>4.9 ★</strong>Avaliação média</div>
            <div><strong>100%</strong>Atendimento dedicado</div>
          </div>
        </div>

        <div class="showcase">
          <div class="showcase-top">
            <span>Painel ${title}</span>
            <span class="live-pill"><span class="live-dot"></span>Atendimento Online</span>
          </div>
          <div class="metric-grid">
            <div class="metric-box"><small>Satisfação</small><strong>98,7%</strong></div>
            <div class="metric-box"><small>Tempo de resposta</small><strong>&lt; 5 min</strong></div>
          </div>
          <div class="mini-bars" aria-hidden="true">
            <div class="bar" style="height:42%"></div>
            <div class="bar" style="height:58%"></div>
            <div class="bar" style="height:50%"></div>
            <div class="bar" style="height:74%"></div>
            <div class="bar" style="height:68%"></div>
            <div class="bar hot" style="height:96%"></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="diferenciais">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <div class="sec-kicker">Por que escolher ${title}</div>
            <h2>Estrutura pensada para encantar e converter</h2>
          </div>
        </div>
        <div class="bento">
          ${bentoCardsHtml}
        </div>
      </div>
    </section>

    <section class="section" id="depoimentos">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <div class="sec-kicker">Prova social</div>
            <h2>O que nossos clientes dizem</h2>
          </div>
        </div>
        <div class="quotes">
          <div class="quote">
            <div class="stars">★★★★★</div>
            <p>“Atendimento impecável do início ao fim. A qualidade e o cuidado nos detalhes superaram todas as expectativas.”</p>
            <footer>— Mariana S. · Cliente verificada</footer>
          </div>
          <div class="quote">
            <div class="stars">★★★★★</div>
            <p>“Experiência rápida, transparente e muito profissional. Recomendo de olhos fechados para quem busca excelência.”</p>
            <footer>— Rafael M. · Empresário</footer>
          </div>
          <div class="quote">
            <div class="stars">★★★★★</div>
            <p>“Desde o primeiro contato pelo WhatsApp ficou claro o nível de organização e dedicação da equipe.”</p>
            <footer>— Camila T. · Cliente recorrente</footer>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="wrap">
        <div class="sec-head">
          <div>
            <div class="sec-kicker">Dúvidas frequentes</div>
            <h2>Tudo claro antes de começar</h2>
          </div>
        </div>
        <div class="faq">
          <details open>
            <summary>Como funciona o atendimento da ${title}?</summary>
            <p>Você entra em contato pelo WhatsApp ou formulário, entendemos sua necessidade em minutos e apresentamos a melhor solução sob medida.</p>
          </details>
          <details>
            <summary>Posso solicitar um orçamento personalizado?</summary>
            <p>Sim! Nosso atendimento analisa seu objetivo e envia uma proposta clara, sem compromisso e com prazos definidos.</p>
          </details>
        </div>
      </div>
    </section>

    <section class="wrap" id="contato">
      <div class="cta-band">
        <div>
          <span class="sec-kicker">Comece agora</span>
          <h2>Pronto para viver a experiência ${title}?</h2>
        </div>
        <a href="#contato" class="btn">${escapeHtml(p.ctaLabel)} →</a>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="wrap" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px">
      <span>© ${new Date().getFullYear()} ${title}. Todos os direitos reservados.</span>
      <span>Modelo ${templateLabel} · ${category}</span>
    </div>
  </footer>

  <a href="#contato" class="wa-float">WhatsApp · Falar agora</a>
</body>
</html>`;
}
