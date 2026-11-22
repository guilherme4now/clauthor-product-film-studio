import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, Loader2, LogIn, Megaphone, Palette, Sparkles, Target, Users, Wand2 } from 'lucide-react';

import { supabase } from '@/lib/supabase';
import { lovable } from '@/integrations/lovable/index';
import { TimeAuthModal } from '@/components/landing/time-auth-modal';
import { generateAlbumConcept } from '@/lib/studio/album-concept.functions';
import {
  BRIEF_LIMITS,
  briefProblem,
  conceptToText,
  type AlbumBrief,
  type AlbumConcept,
} from '@/lib/studio/album-concept';
import { cn } from '@/lib/utils';

const BRIEF_STORAGE_KEY = 'clauthor-studio-brief';

const FIELD =
  'w-full rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-3 text-base text-white placeholder:text-zinc-500 outline-none transition-colors duration-200 focus:border-[#E5484D]/60 focus:bg-white/[0.06] sm:text-sm';

type AuthStatus = 'loading' | 'in' | 'out';

type Props = {
  brief: AlbumBrief;
  concept: AlbumConcept | null;
  pieceCount: number;
  productSuggestion?: string;
  context: { campaignType?: string; action?: string; theme?: string; style?: string; instruction?: string };
  onBriefChange: (brief: AlbumBrief) => void;
  onConcept: (concept: AlbumConcept | null) => void;
};

function useAuthStatus(): AuthStatus {
  const [status, setStatus] = useState<AuthStatus>('loading');
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setStatus(data.session ? 'in' : 'out');
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setStatus(session ? 'in' : 'out'));
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return status;
}

export function StudioConcept({ brief, concept, pieceCount, productSuggestion, context, onBriefChange, onConcept }: Props) {
  const auth = useAuthStatus();
  const generate = useServerFn(generateAlbumConcept);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [copied, setCopied] = useState(false);

  // Bring back what the customer typed before signing in (Google sign-in reloads the page).
  useEffect(() => {
    const empty = !brief.objective && !brief.audience && !brief.product;
    if (!empty) return;
    try {
      const saved = window.sessionStorage.getItem(BRIEF_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AlbumBrief>;
        onBriefChange({
          objective: parsed.objective ?? '',
          audience: parsed.audience ?? '',
          product: parsed.product ?? productSuggestion ?? '',
        });
        return;
      }
    } catch {
      /* ignore unreadable storage */
    }
    if (productSuggestion) onBriefChange({ ...brief, product: productSuggestion });
    // Only on first show of the step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patch: Partial<AlbumBrief>) => {
    const next = { ...brief, ...patch };
    onBriefChange(next);
    try {
      window.sessionStorage.setItem(BRIEF_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage may be blocked */
    }
  };

  const handleGenerate = async () => {
    const problem = briefProblem(brief);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await generate({ data: { ...brief, pieceCount, context } });
      if (result.ok) {
        onConcept(result.concept);
      } else {
        setError(result.error);
      }
    } catch {
      setError('Não foi possível gerar a proposta agora. Confira se você está conectado e tente de novo.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    const result = await lovable.auth.signInWithOAuth('google', { redirect_uri: `${window.location.origin}/estudio` });
    if (result.error) setError('Não foi possível entrar com o Google. Tente novamente.');
  };

  const handleCopy = async () => {
    if (!concept) return;
    try {
      await navigator.clipboard.writeText(conceptToText(concept));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
  };

  return (
    <div className="rounded-3xl border border-[#E5484D]/30 bg-gradient-to-b from-[#1A0D0E]/70 to-[#111]/90 p-5 shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)] sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E5484D]/20 text-[#FCA5A5]">
          <Wand2 className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E5484D]">Etapa 5 · Briefing</p>
          <h3 className="mt-1.5 font-[family-name:var(--font-sora)] text-xl font-semibold text-white sm:text-2xl">Proposta criativa com IA</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
            Conte o objetivo, o público e o produto. Os agentes devolvem o conceito do álbum e o texto de cada imagem.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-zinc-200">
            <Target className="h-4 w-4 text-[#E5484D]" aria-hidden="true" /> Objetivo da campanha
          </span>
          <textarea
            value={brief.objective}
            onChange={(e) => update({ objective: e.target.value })}
            maxLength={BRIEF_LIMITS.objective.max}
            rows={2}
            placeholder="Ex.: vender mais kits de presente no Natal pelo Instagram"
            className={cn(FIELD, 'resize-none')}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-zinc-200">
            <Users className="h-4 w-4 text-[#E5484D]" aria-hidden="true" /> Público
          </span>
          <input
            type="text"
            value={brief.audience}
            onChange={(e) => update({ audience: e.target.value })}
            maxLength={BRIEF_LIMITS.audience.max}
            placeholder="Ex.: mulheres de 25 a 45 anos que cuidam da pele"
            className={FIELD}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-zinc-200">
            <Megaphone className="h-4 w-4 text-[#E5484D]" aria-hidden="true" /> Produto
          </span>
          <input
            type="text"
            value={brief.product}
            onChange={(e) => update({ product: e.target.value })}
            maxLength={BRIEF_LIMITS.product.max}
            placeholder="Ex.: sérum facial com vitamina C"
            className={FIELD}
          />
        </label>
      </div>

      {auth === 'out' ? (
        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-white">
            <LogIn className="h-4 w-4 text-[#E5484D]" aria-hidden="true" /> Entre na sua conta para gerar a proposta
          </p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">O que você escreveu fica guardado enquanto você entra.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handleGoogle()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#111] transition-opacity hover:opacity-90"
            >
              Continuar com Google
            </button>
            <button
              type="button"
              onClick={() => setShowLogin(true)}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/5"
            >
              Entrar com e-mail ou WhatsApp
            </button>
          </div>
          <a href="/login" target="_blank" rel="noopener" className="mt-3 inline-block text-xs font-medium text-zinc-400 underline-offset-2 hover:text-white hover:underline">
            Ainda não tem conta? Criar conta grátis
          </a>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={loading || auth === 'loading'}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_40px_-12px_rgba(229,72,77,0.9)] transition-all hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60 sm:w-auto"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
          {loading ? 'Os agentes estão criando…' : concept ? 'Gerar outra proposta' : 'Gerar proposta com IA'}
        </button>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-[#FCA5A5]">
          {error}
        </p>
      ) : null}

      {concept ? (
        <div className="mt-6 space-y-4 border-t border-white/10 pt-5" aria-live="polite">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5484D]">Conceito</p>
              <h4 className="mt-1 font-[family-name:var(--font-sora)] text-lg font-semibold text-white sm:text-xl">{concept.conceptName}</h4>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/5"
            >
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? 'Copiado' : 'Copiar textos'}
            </button>
          </div>
          <p className="text-sm leading-relaxed text-zinc-200">{concept.bigIdea}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            {concept.tone ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="text-xs font-semibold text-zinc-400">Tom de voz</p>
                <p className="mt-1 text-sm text-white">{concept.tone}</p>
              </div>
            ) : null}
            {concept.visualDirection ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" /> Direção visual
                </p>
                <p className="mt-1 text-sm text-white">{concept.visualDirection}</p>
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl border border-[#E5484D]/25 bg-[#E5484D]/[0.07] p-4">
            {concept.headline ? <p className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">{concept.headline}</p> : null}
            {concept.tagline ? <p className="mt-1 text-sm text-zinc-200">{concept.tagline}</p> : null}
            {concept.callToAction ? (
              <span className="mt-3 inline-flex rounded-full bg-[#E5484D] px-3.5 py-1.5 text-xs font-semibold text-white">{concept.callToAction}</span>
            ) : null}
          </div>

          <div>
            <p className="text-sm font-semibold text-white">Texto de cada imagem</p>
            <ol className="mt-2 space-y-2">
              {concept.pieces.map((piece, i) => (
                <li key={i} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-white">{piece.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-zinc-300">{piece.caption}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {concept.hashtags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {concept.hashtags.map((tag) => (
                <span key={tag} className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-xs text-zinc-300">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {showLogin ? <TimeAuthModal onClose={() => setShowLogin(false)} onAuthenticated={() => setShowLogin(false)} /> : null}
    </div>
  );
}
