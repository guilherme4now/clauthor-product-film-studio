import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { productSquads } from '@/lib/product-squads-data';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';

const InfluencerWizard = lazy(() => import('@/components/landing/influencer-wizard').then(m => ({ default: m.InfluencerWizard })));
const influencerTeam = productSquads.find(team => team.id === 'squad-influencer-ia');

export function BrandInfluencerPanel({ projectId, dna, onClose, onCreditsChange }: {
  projectId: string;
  dna: BrandDNA;
  onClose: () => void;
  onCreditsChange?: (credits: number) => void;
}) {
  if (!influencerTeam) return <p role="alert">O estúdio de Influencer IA está indisponível. Tente novamente mais tarde.</p>;
  return (
    <section className="space-y-3" aria-label="Influencer IA da marca">
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <h3 className="text-base font-semibold text-white">Influencer IA · {dna.brandName || dna.name}</h3>
        <p className="mt-1 text-sm text-white/65">Crie uma apresentadora virtual para seu produto. O público, o tom e a direção visual vêm do DNA da marca. Revise o roteiro e o custo antes de gerar o vídeo.</p>
        <p className="mt-2 text-xs text-white/55">O rascunho fica vinculado a esta marca. Envie a foto real do produto e confirme as informações; não serão inventados preços, depoimentos ou benefícios.</p>
      </div>
      <Suspense fallback={<p className="flex items-center gap-2 text-sm text-white/65"><Loader2 size={16} className="animate-spin" /> Carregando Influencer IA…</p>}>
        <InfluencerWizard
          key={projectId}
          team={influencerTeam}
          variant="workspace"
          embedded
          onClose={onClose}
          onCreditsChange={onCreditsChange}
          brandContext={{
            projectId,
            brandName: dna.brandName || dna.name,
            audience: dna.audience,
            tone: dna.toneOfVoice,
            visualDirection: [
              dna.specialty ? `Especialidade da marca: ${dna.specialty}.` : '',
              dna.differential ? `Diferencial informado: ${dna.differential}.` : '',
              dna.visualDirection,
            ].filter(Boolean).join(' '),
            palette: dna.colorPalette.map(color => color.hex),
          }}
        />
      </Suspense>
    </section>
  );
}
