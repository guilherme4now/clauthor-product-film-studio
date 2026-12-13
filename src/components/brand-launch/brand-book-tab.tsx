import { BookOpen, Download, Printer } from 'lucide-react';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { TRADEMARK_DISCLAIMER } from '@/lib/brand-launch/domain';
import type { BrandMockup } from '@/lib/brand-launch/mockups';
import type { VisualIdentity } from '@/lib/brand-launch/visual-identity';
import type { WebsiteProject } from '@/lib/brand-launch/website';
import { downloadBrandKitZip } from '@/lib/brand-launch/brand-kit-zip';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10';

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function BrandBookTab({
  dna,
  identity,
  mockups,
  website = null,
}: {
  dna: BrandDNA | null;
  identity: VisualIdentity | null;
  mockups: BrandMockup[];
  website?: WebsiteProject | null;
}) {
  if (!dna) {
    return (
      <div className={`${card} p-8 text-center`}>
        <BookOpen className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-base font-semibold">Manual da marca indisponível ainda</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Gere o Brand DNA e a identidade visual para compilar o manual da marca completo e exportável.
        </p>
      </div>
    );
  }

  const kitMockups = mockups.filter((m) => m.inKit);
  const shownMockups = kitMockups.length > 0 ? kitMockups : mockups.slice(0, 4);

  const exportJson = () => {
    const payload = { brandDna: dna, visualIdentity: identity, kitMockupsCount: kitMockups.length, disclaimer: TRADEMARK_DISCLAIMER };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dna.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-brand-book.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <p className="text-xs text-white/55">Manual da marca (Brand Book)</p>
          <h2 className="text-xl font-semibold">{dna.name}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E5484D] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d13b40]"
            onClick={() =>
              downloadBrandKitZip({
                brandName: dna.name,
                brandDna: dna,
                visualIdentity: identity,
                mockups,
                website,
              })
            }
          >
            <Download size={13} aria-hidden="true" /> Baixar Kit Completo (.zip)
          </button>
          <button type="button" className={btnGhost} onClick={exportJson}>
            <Download size={13} aria-hidden="true" /> Exportar JSON
          </button>
          <button type="button" className={btnGhost} onClick={() => window.print()}>
            <Printer size={13} aria-hidden="true" /> Imprimir / Salvar PDF
          </button>
        </div>
      </div>

      <div className={`${card} space-y-5 p-5`}>
        {identity && (
          <div className="flex items-center justify-center rounded-xl bg-white p-6">
            <img src={svgToDataUri(identity.logos.primary.svg)} alt={dna.name} className="max-h-28 w-auto" />
          </div>
        )}

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white/55">1. Essência e Posicionamento</h3>
          <p className="mt-1.5 text-sm font-semibold">{dna.slogan}</p>
          <p className="mt-1 text-sm text-white/80">{dna.positioning}</p>
          <p className="mt-2 text-xs leading-relaxed text-white/70">{dna.shortManifesto}</p>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white/55">2. Voz e Linguagem</h3>
          <p className="mt-1 text-xs text-white/80">
            <strong>Arquétipo:</strong> {dna.archetype} · <strong>Tom de voz:</strong> {dna.toneOfVoice}
          </p>
          <p className="mt-1 text-xs text-emerald-200">
            <strong>Usar:</strong> {dna.wordsToUse.join(', ') || '—'}
          </p>
          <p className="mt-1 text-xs text-red-200">
            <strong>Evitar:</strong> {dna.wordsToAvoid.join(', ') || '—'}
          </p>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-white/55">3. Cores e Tipografia</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {dna.colorPalette.map((c) => (
              <div key={c.hex} className="flex items-center gap-2 rounded-lg bg-black/25 px-2.5 py-1.5 text-xs">
                <span className="h-4 w-4 rounded" style={{ backgroundColor: c.hex }} />
                <span>{c.name}</span>
                <span className="font-mono text-white/60">{c.hex}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-white/75">
            Títulos: <strong>{dna.typography.headings}</strong> · Textos: <strong>{dna.typography.body}</strong>
          </p>
        </section>

        {dna.usageRules.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white/55">4. Regras de uso</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-white/75">
              {dna.usageRules.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </section>
        )}

        {shownMockups.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white/55">5. Aplicações selecionadas</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {shownMockups.map((m) => (
                <img key={m.id} src={svgToDataUri(m.svg)} alt={m.label} className="aspect-[3/2] w-full rounded-xl object-cover" />
              ))}
            </div>
          </section>
        )}

        <p className="border-t border-white/10 pt-3 text-[11px] text-white/50">{TRADEMARK_DISCLAIMER}</p>
      </div>
    </div>
  );
}
