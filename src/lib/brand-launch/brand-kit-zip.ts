/**
 * 1-Click Complete Brand Kit ZIP exporter.
 * Reuses the repo's zero-dependency `buildZipBytes` / `downloadZipArchive` utility
 * to package SVG logos, deterministic mockups, printable Brand Book HTML,
 * responsive HTML5 website, and a quick-start README into a single `.zip` file.
 */
import { buildZipBytes, downloadZipArchive, type ZipEntry } from '@/lib/studio/zip-export';
import type { BrandDNA } from './brand-dna';
import { TRADEMARK_DISCLAIMER } from './domain';
import type { BrandMockup } from './mockups';
import type { VisualIdentity } from './visual-identity';
import { exportWebsiteHtml, sanitizeSiteText, type WebsiteProject } from './website';

export type BrandKitZipInput = {
  brandName: string;
  brandDna: BrandDNA | null;
  visualIdentity: VisualIdentity | null;
  mockups: BrandMockup[];
  website: WebsiteProject | null;
};

function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'marca'
  );
}

function escapeHtml(s: string): string {
  return sanitizeSiteText(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildBrandBookHtml(input: BrandKitZipInput): string {
  const dna = input.brandDna;
  const id = input.visualIdentity;
  const name = escapeHtml(dna?.name || input.brandName);
  const slogan = escapeHtml(dna?.slogan || '');
  const primaryHex = id?.primaryPalette[0]?.hex ?? dna?.colorPalette[0]?.hex ?? '#E5484D';
  const headingFont = escapeHtml(id?.typography.headings ?? dna?.typography.headings ?? 'Plus Jakarta Sans');
  const bodyFont = escapeHtml(id?.typography.body ?? dna?.typography.body ?? 'Inter');

  const swatches = (id ? [...id.primaryPalette, ...id.secondaryPalette] : dna?.colorPalette ?? [])
    .map(
      (c) =>
        `<div style="border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;background:#fff"><div style="height:64px;background:${escapeHtml(c.hex)}"></div><div style="padding:10px"><strong style="display:block;font-size:13px">${escapeHtml(c.name)}</strong><code style="font-size:12px;color:#555">${escapeHtml(c.hex)}</code></div></div>`,
    )
    .join('');

  const primaryLogo = id?.logos.primary?.svg ?? '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Manual da Marca · ${name}</title>
  <style>
    body{margin:0;background:#f8f9fb;color:#111318;font-family:'${bodyFont}',system-ui,-apple-system,sans-serif;line-height:1.6}
    main{max-width:860px;margin:0 auto;padding:40px 24px 64px}
    header{padding:36px;border-radius:20px;background:#0e1015;color:#fff;margin-bottom:28px}
    h1,h2,h3{font-family:'${headingFont}',system-ui,sans-serif;margin:0}
    h1{font-size:32px;letter-spacing:-0.02em}
    section{background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:24px;margin-bottom:20px}
    h2{font-size:18px;margin-bottom:12px;color:${escapeHtml(primaryHex)}}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}
    .logo-box{margin-top:20px;padding:20px;border-radius:14px;background:#161922;display:inline-block}
    .pill{display:inline-block;padding:4px 10px;border-radius:999px;background:#f1f3f5;font-size:12px;margin:0 6px 6px 0}
    footer{margin-top:28px;font-size:12px;color:#6b7280;text-align:center}
  </style>
</head>
<body>
  <main>
    <header>
      <p style="margin:0 0 6px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.7">MANUAL DA MARCA · CLAUTHOR BRAND LAUNCH</p>
      <h1>${name}</h1>
      ${slogan ? `<p style="margin:8px 0 0;font-size:16px;opacity:.85">${slogan}</p>` : ''}
      ${primaryLogo ? `<div class="logo-box">${primaryLogo}</div>` : ''}
    </header>
    ${
      dna
        ? `<section>
      <h2>1. DNA &amp; Posicionamento</h2>
      <p><strong>Categoria:</strong> ${escapeHtml(dna.category)} · <strong>Arquétipo:</strong> ${escapeHtml(dna.archetype)}</p>
      <p><strong>Posicionamento:</strong> ${escapeHtml(dna.positioning)}</p>
      <p><strong>Proposta de valor:</strong> ${escapeHtml(dna.valueProposition)}</p>
      <p><strong>Público-alvo:</strong> ${escapeHtml(dna.audience)}</p>
      <p><strong>Manifesto:</strong> ${escapeHtml(dna.shortManifesto)}</p>
    </section>
    <section>
      <h2>2. Tom de Voz &amp; Vocabulário</h2>
      <p>${escapeHtml(dna.toneOfVoice)}</p>
      <p><strong>Palavras recomendadas:</strong> ${dna.wordsToUse.map((w) => `<span class="pill">${escapeHtml(w)}</span>`).join('')}</p>
      <p><strong>Palavras a evitar:</strong> ${dna.wordsToAvoid.map((w) => `<span class="pill">${escapeHtml(w)}</span>`).join('')}</p>
    </section>`
        : ''
    }
    ${
      swatches
        ? `<section>
      <h2>3. Paleta de Cores &amp; Tipografia</h2>
      <p><strong>Títulos:</strong> ${headingFont} · <strong>Textos:</strong> ${bodyFont}</p>
      <div class="grid">${swatches}</div>
    </section>`
        : ''
    }
    ${
      dna?.usageRules?.length
        ? `<section>
      <h2>4. Regras de Uso</h2>
      <ul>${dna.usageRules.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
    </section>`
        : ''
    }
    <footer>${escapeHtml(TRADEMARK_DISCLAIMER)}</footer>
  </main>
</body>
</html>`;
}

export function buildBrandKitZipEntries(input: BrandKitZipInput): ZipEntry[] {
  const enc = new TextEncoder();
  const entries: ZipEntry[] = [];
  const slug = slugify(input.brandDna?.name || input.brandName);

  if (input.visualIdentity) {
    for (const logo of Object.values(input.visualIdentity.logos)) {
      entries.push({
        filename: `01-logos/${slug}-${logo.key}.svg`,
        data: enc.encode(logo.svg),
      });
    }
  }

  for (const mockup of input.mockups) {
    if (mockup.boardId || !mockup.svg?.trim()) continue;
    entries.push({
      filename: `02-mockups/${slug}-${mockup.kind}.svg`,
      data: enc.encode(mockup.svg),
    });
  }

  entries.push({
    filename: `03-manual-da-marca/manual-${slug}.html`,
    data: enc.encode(buildBrandBookHtml(input)),
  });

  if (input.website) {
    entries.push({
      filename: `04-site/index.html`,
      data: enc.encode(exportWebsiteHtml(input.website, input.visualIdentity, input.mockups)),
    });
  }

  const readme = [
    `CLAUTHOR BRAND LAUNCH — KIT COMPLETO DA MARCA: ${input.brandDna?.name || input.brandName}`,
    '====================================================================',
    '',
    'Conteúdo do pacote:',
    '  01-logos/           → 6 versões vetoriais em SVG (principal, secundária, símbolo, horizontal, vertical, monocromática)',
    '  02-mockups/         → 8 mockups vetoriais consistentes com sua identidade',
    '  03-manual-da-marca/ → Manual da Marca em HTML pronto para imprimir ou salvar em PDF',
    '  04-site/            → Site completo responsivo em HTML5 pronto para publicação',
    '',
    input.brandDna ? `Slogan: ${input.brandDna.slogan}` : '',
    input.brandDna ? `Tipografia: ${input.brandDna.typography.headings} / ${input.brandDna.typography.body}` : '',
    input.brandDna
      ? `Cores: ${input.brandDna.colorPalette.map((c) => `${c.name} (${c.hex})`).join(', ')}`
      : '',
    '',
    'Aviso legal sobre marcas:',
    TRADEMARK_DISCLAIMER,
    '',
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  entries.push({
    filename: 'LEIA-ME.txt',
    data: enc.encode(readme),
  });

  return entries;
}

export function buildBrandKitZipBytes(input: BrandKitZipInput): Uint8Array {
  return buildZipBytes(buildBrandKitZipEntries(input));
}

export function downloadBrandKitZip(input: BrandKitZipInput): void {
  const slug = slugify(input.brandDna?.name || input.brandName);
  downloadZipArchive(buildBrandKitZipEntries(input), `${slug}-kit-completo.zip`);
}
