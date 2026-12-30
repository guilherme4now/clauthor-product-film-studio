/**
 * Print-ready A4 Brand Identity Manual (PDF via native browser print engine)
 * & Editable Project JSON exporter. Pure TypeScript, zero external PDF binary bloat,
 * preserves crisp vector SVG logos and converts HEX to RGB + CMYK for print shops.
 */
import type { BrandDNA } from './brand-dna';
import type { BrandMockup } from './mockups';
import { escapeXml, type VisualIdentity } from './visual-identity';
import { publishedSiteUrl, type WebsiteProject } from './website';

export function hexToRgbAndCmyk(hex: string): { rgb: string; cmyk: string } {
  const clean = hex.replace('#', '').trim();
  const n = parseInt(clean.length === 6 ? clean : '111114', 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;

  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const k = 1 - Math.max(rf, gf, bf);
  const c = k >= 1 ? 0 : Math.round(((1 - rf - k) / (1 - k)) * 100);
  const m = k >= 1 ? 0 : Math.round(((1 - gf - k) / (1 - k)) * 100);
  const y = k >= 1 ? 0 : Math.round(((1 - bf - k) / (1 - k)) * 100);
  const kp = Math.round(k * 100);

  return {
    rgb: `${r}, ${g}, ${b}`,
    cmyk: `${c}% ${m}% ${y}% ${kp}%`,
  };
}

/** Builds a self-contained A4 print-ready HTML document for the Brand Identity Book (PDF). */
export function buildBrandBookPdfHtml(input: {
  dna: BrandDNA;
  identity: VisualIdentity;
  mockups: BrandMockup[];
  website?: WebsiteProject | null;
}): string {
  const { dna, identity, mockups, website } = input;
  const primary = dna.colorPalette[0]?.hex || '#111114';
  const accent = dna.colorPalette[2]?.hex || '#6366F1';

  const logoCards = Object.values(identity.logos)
    .map(
      (logo) => `
      <div class="logo-card">
        <div class="logo-stage ${logo.recommendedBg === 'dark' ? 'dark' : 'light'}">${logo.svg}</div>
        <div class="logo-meta"><strong>${escapeXml(logo.label)}</strong><span>${escapeXml(logo.description)}</span></div>
      </div>`,
    )
    .join('');

  const swatches = dna.colorPalette
    .map((c) => {
      const { rgb, cmyk } = hexToRgbAndCmyk(c.hex);
      const usageText = (c as { usage?: string; role?: string }).usage ?? (c as { role?: string }).role ?? '';
      return `
      <div class="swatch">
        <div class="swatch-color" style="background:${escapeXml(c.hex)}"></div>
        <div class="swatch-info">
          <strong>${escapeXml(c.name || c.hex)}</strong>
          <div>HEX: <code>${escapeXml(c.hex)}</code></div>
          <div>RGB: <code>${rgb}</code></div>
          <div>CMYK: <code>${cmyk}</code></div>
          <span class="usage">${escapeXml(usageText)}</span>
        </div>
      </div>`;
    })
    .join('');

  const mockupItems = mockups
    .slice(0, 6)
    .map((m) => {
      const img = m.aiImageUrl
        ? `<img src="${escapeXml(m.aiImageUrl)}" alt="${escapeXml(m.label)}" />`
        : `<div class="svg-wrap">${m.svg}</div>`;
      return `<div class="mockup-card">${img}<span>${escapeXml(m.label)}</span></div>`;
    })
    .join('');

  const rulesList = (dna.usageRules ?? [])
    .map((r) => `<li>${escapeXml(r)}</li>`)
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Manual de Identidade Visual — ${escapeXml(dna.name)}</title>
  <link rel="stylesheet" href="${escapeXml(identity.typography.googleFontsUrl)}" />
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: '${escapeXml(identity.typography.body)}', Inter, system-ui, sans-serif;
      color: #111114; background: #fff; line-height: 1.55; -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .page { page-break-after: always; padding: 8px 0; }
    .page:last-child { page-break-after: auto; }
    .cover {
      min-height: 255mm; display: flex; flex-direction: column; justify-content: space-between;
      padding: 28mm 20mm; border-radius: 16px; background: ${escapeXml(primary)}; color: #fff;
    }
    .cover .eyebrow { font-size: 11px; letter-spacing: 3px; text-transform: uppercase; opacity: .7; }
    .cover h1 {
      font-family: '${escapeXml(identity.typography.headings)}', Georgia, serif;
      font-size: 52px; margin: 12px 0 8px; line-height: 1.05; letter-spacing: -0.02em;
    }
    .cover .slogan { font-size: 18px; opacity: .85; max-width: 460px; }
    .cover-logo { max-width: 240px; background: rgba(255,255,255,0.96); padding: 18px 24px; border-radius: 14px; }
    .cover-logo svg { width: 100%; height: auto; display: block; }
    .cover-foot { display: flex; justify-content: space-between; font-size: 11px; opacity: .7; border-top: 1px solid rgba(255,255,255,.2); padding-top: 12px; }
    h2 {
      font-family: '${escapeXml(identity.typography.headings)}', Georgia, serif;
      font-size: 24px; margin: 0 0 12px; padding-bottom: 6px; border-bottom: 2px solid ${escapeXml(accent)};
    }
    .lead { font-size: 13.5px; color: #3f3f46; margin: 0 0 16px; }
    .dna-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
    .box { border: 1px solid #e4e4e7; border-radius: 12px; padding: 14px; background: #fafafa; }
    .box strong { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #71717a; margin-bottom: 4px; }
    .logo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .logo-card { border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden; }
    .logo-stage { height: 110px; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .logo-stage.light { background: #fff; }
    .logo-stage.dark { background: #111114; }
    .logo-stage svg { max-width: 100%; max-height: 82px; }
    .logo-meta { padding: 10px; font-size: 11px; border-top: 1px solid #e4e4e7; }
    .logo-meta strong { display: block; font-size: 12px; }
    .logo-meta span { color: #71717a; }
    .swatch-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 18px; }
    .swatch { border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden; }
    .swatch-color { height: 64px; }
    .swatch-info { padding: 10px; font-size: 11px; }
    .swatch-info strong { display: block; font-size: 13px; margin-bottom: 4px; }
    .swatch-info code { font-family: ui-monospace, monospace; font-size: 10.5px; }
    .swatch-info .usage { display: block; margin-top: 4px; color: #71717a; }
    .mockup-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .mockup-card { border: 1px solid #e4e4e7; border-radius: 12px; overflow: hidden; }
    .mockup-card img, .mockup-card .svg-wrap svg { width: 100%; height: 155px; object-fit: cover; display: block; }
    .mockup-card span { display: block; padding: 8px 10px; font-size: 11.5px; font-weight: 600; }
    ul { margin: 8px 0 0; padding-left: 18px; font-size: 12.5px; color: #27272a; }
    .print-bar { position: fixed; right: 16px; top: 16px; display: flex; gap: 8px; }
    .print-bar button {
      background: #111114; color: #fff; border: 0; border-radius: 999px; padding: 10px 18px;
      font: 600 12px/1 Inter, sans-serif; cursor: pointer; box-shadow: 0 8px 20px rgba(0,0,0,.2);
    }
    @media print { .print-bar { display: none; } }
  </style>
</head>
<body>
  <div class="print-bar"><button onclick="window.print()">Salvar como PDF (A4)</button></div>

  <section class="page">
    <div class="cover">
      <div>
        <div class="eyebrow">Manual de Identidade Visual · Brand Book</div>
        <h1>${escapeXml(dna.name)}</h1>
        <p class="slogan">${escapeXml(dna.slogan || dna.positioning)}</p>
      </div>
      <div class="cover-logo">${identity.logos.primary.svg}</div>
      <div class="cover-foot">
        <span>${escapeXml(dna.category)}</span>
        <span>${website?.published && website.subdomain ? escapeXml(publishedSiteUrl(website.subdomain)) : 'CLauthor Brand Studio'} · v${identity.version}</span>
      </div>
    </div>
  </section>

  <section class="page">
    <h2>1. Estratégia &amp; Brand DNA</h2>
    <p class="lead">${escapeXml(dna.shortManifesto || dna.description)}</p>
    <div class="dna-grid">
      <div class="box"><strong>Posicionamento</strong>${escapeXml(dna.positioning)}</div>
      <div class="box"><strong>Proposta de Valor</strong>${escapeXml(dna.valueProposition)}</div>
      <div class="box"><strong>Público-Alvo</strong>${escapeXml(dna.audience)}</div>
      <div class="box"><strong>Arquétipo &amp; Tom de Voz</strong>${escapeXml(dna.archetype)} · ${escapeXml(dna.toneOfVoice)}</div>
    </div>

    <h2>2. Sistema de Logotipos (Vetorial)</h2>
    <div class="logo-grid">${logoCards}</div>
  </section>

  <section class="page">
    <h2>3. Paleta de Cores (HEX · RGB · CMYK)</h2>
    <div class="swatch-grid">${swatches}</div>

    <h2>4. Tipografia Institucional</h2>
    <div class="dna-grid">
      <div class="box">
        <strong>Títulos &amp; Display</strong>
        <div style="font-family:'${escapeXml(identity.typography.headings)}',serif;font-size:28px;font-weight:700;margin-top:4px;">${escapeXml(identity.typography.headings)}</div>
      </div>
      <div class="box">
        <strong>Textos &amp; Interface</strong>
        <div style="font-family:'${escapeXml(identity.typography.body)}',sans-serif;font-size:16px;margin-top:8px;">${escapeXml(identity.typography.body)} — ${escapeXml(identity.typography.notes)}</div>
      </div>
    </div>

    <h2>5. Regras de Uso da Marca</h2>
    <ul>${rulesList || '<li>Preservar área de respiro equivalente à altura do símbolo.</li><li>Nunca distorcer proporções ou alterar as cores oficiais.</li>'}</ul>
  </section>

  <section class="page">
    <h2>6. Aplicações &amp; Mockups Oficiais</h2>
    <div class="mockup-grid">${mockupItems}</div>
  </section>
</body>
</html>`;
}

/** Opens the print-ready Brand Book PDF window in the browser. */
export function openBrandBookPdfPrintWindow(input: {
  dna: BrandDNA;
  identity: VisualIdentity;
  mockups: BrandMockup[];
  website?: WebsiteProject | null;
}): void {
  const html = buildBrandBookPdfHtml(input);
  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
  setTimeout(() => {
    try {
      w.print();
    } catch {
      // User can also click "Salvar como PDF (A4)" button inside the window
    }
  }, 450);
}
