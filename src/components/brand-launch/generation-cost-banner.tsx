import { CheckCircle2, Coins, Database, CircleCheck, XCircle, Clock } from 'lucide-react';
import {
  GENERATION_CACHE_STATE_LABELS,
  type GenerationCacheState,
} from '@/lib/branding/generation-cache';

const BADGE_STYLE: Record<GenerationCacheState, string> = {
  cached: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  reused: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  new_generation: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
  pending_approval: 'border-purple-400/35 bg-purple-500/15 text-purple-200',
  failed: 'border-red-400/35 bg-red-500/15 text-red-200',
};

export function GenerationCacheBadge({ state }: { state: GenerationCacheState }) {
  const Icon =
    state === 'cached' || state === 'reused'
      ? Database
      : state === 'new_generation'
        ? CircleCheck
        : state === 'failed'
          ? XCircle
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${BADGE_STYLE[state]}`}
    >
      <Icon size={11} aria-hidden="true" />
      {GENERATION_CACHE_STATE_LABELS[state]}
    </span>
  );
}

export function GenerationCostBanner({
  cacheState,
  provider,
  model,
  estimatedCostUsd,
  savedCostUsd,
  consentForPlatformLibrary = false,
  onToggleConsent,
  notice,
}: {
  cacheState: GenerationCacheState;
  provider: string;
  model: string;
  estimatedCostUsd: number;
  savedCostUsd: number;
  consentForPlatformLibrary?: boolean;
  onToggleConsent?: (next: boolean) => void;
  notice?: string;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <GenerationCacheBadge state={cacheState} />
          <span className="text-white/60">
            {provider} · <span className="font-mono text-[11px] text-white/80">{model}</span>
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1 text-white/75">
            <Coins size={12} aria-hidden="true" />
            Custo est.: <strong>US$ {estimatedCostUsd.toFixed(3)}</strong>
          </span>
          {savedCostUsd > 0 && (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <CheckCircle2 size={12} aria-hidden="true" />
              Economizado: <strong>US$ {savedCostUsd.toFixed(3)}</strong>
            </span>
          )}
        </div>
      </div>

      {notice && <p className="text-[11px] text-white/65">{notice}</p>}

      {onToggleConsent && (
        <label className="flex items-center gap-2 pt-1 text-[11px] text-white/75">
          <input
            type="checkbox"
            checked={consentForPlatformLibrary}
            onChange={(e) => onToggleConsent(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#E5484D]"
          />
          Permitir que este resultado seja usado como referência geral do Clauthor
        </label>
      )}
    </div>
  );
}
