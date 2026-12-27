import { BrandingSegmentOptions } from './branding-segment-options';
import { BusinessSpecialtyFields } from './business-specialty-fields';
import { resolveBusinessSpecialtySegment } from '@/lib/branding/business-specialty';
import { BRANDING_SEGMENT_PROFILES, findExactBrandingSegment, type BrandingSegmentId } from '@/lib/branding/segment-intelligence';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  EyeOff,
  Globe,
  Heart,
  Loader2,
  MinusCircle,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CREATIVE_AVAILABILITY_DISCLAIMER,
  NAME_OPTIONS_COUNT,
  REFINE_LABELS,
  STEP_LABELS,
  TRADEMARK_DISCLAIMER,
  brandBriefSchema,
  overallScore,
  type BrandBriefInput,
  type BrandNameOption,
  type BrandProject,
  type BrandRun,
  type NameRefineMode,
  type StepStatus,
} from '@/lib/brand-launch/domain';
import {
  approveNameFn,
  checkNameDomainsFn,
  createBrandRunFn,
  deleteBrandProjectFn,
  executeBrandRunFn,
  getBrandRunFn,
  listBrandProjectsFn,
  regenerateNamesFn,
  updateNameOptionFn,
} from '@/lib/brand-launch/brand-launch.functions';
import type { BrandDNA, BrandDnaVersionRecord } from '@/lib/brand-launch/brand-dna';
import type { BrandMockup } from '@/lib/brand-launch/mockups';
import type { InpiDatasetStatus, NameTrademarkReport } from '@/lib/brand-launch/trademark-search';
import type { VisualIdentity } from '@/lib/brand-launch/visual-identity';
import type { WebsiteProject } from '@/lib/brand-launch/website';
import { publishedSiteUrl } from '@/lib/brand-launch/website';
import { formatInpiBaseVersionForUser, formatInpiSourceForUser } from './inpi-risk-help';
import { TrademarkTab, riskBadgeClass, riskText } from './trademark-tab';
import { BrandDnaTab } from './brand-dna-tab';
import { VisualIdentityTab } from './visual-identity-tab';
import { MockupsTab } from './mockups-tab';
import { WebsiteTab } from './website-tab';
import { BrandBookTab } from './brand-book-tab';
import { HistoryTab, SettingsTab } from './history-settings-tab';
import { ClientPrivateAssetsPanel } from './client-private-assets-panel';
import { GenerationTimelinePanel } from './generation-timeline-panel';
import { SocialCampaign15Studio } from './social-campaign-15-studio';
import { BrandInfluencerPanel } from './brand-influencer-panel';
import { ConnectorHubPanel } from '@/components/connectors/connector-hub-panel';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#d13b40] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50';
const field =
  'w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white placeholder:text-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5484D]';

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Algo deu errado. Tente novamente.');

type ProjectItem = { project: BrandProject; run: BrandRun | null; approvedName: string | null };
type Screen = { kind: 'list' } | { kind: 'new' } | { kind: 'project'; runId: string };

export type BrandWorkspaceTab =
  | 'overview'
  | 'names'
  | 'trademark'
  | 'dna'
  | 'references'
  | 'identity'
  | 'social15'
  | 'influencer'
  | 'mockups'
  | 'website'
  | 'brandbook'
  | 'history'
  | 'connectors'
  | 'settings';

export type BrandLaunchWorkspaceProps = {
  initialRunId?: string | null;
  initialTab?: BrandWorkspaceTab;
  initialScreen?: 'list' | 'new';
  influencerEnabled?: boolean;
  onCreditsChange?: (credits: number) => void;
  onRunChange?: (runId: string | null, tab: BrandWorkspaceTab) => void;
  onSnapshot?: (data: Data) => void;
};

export function BrandLaunchWorkspace({
  initialRunId = null,
  initialTab = 'overview',
  initialScreen = 'list',
  influencerEnabled = false,
  onCreditsChange,
  onRunChange,
  onSnapshot,
}: BrandLaunchWorkspaceProps = {}) {
  const [screen, setScreen] = useState<Screen>(() =>
    initialRunId ? { kind: 'project', runId: initialRunId } : { kind: initialScreen },
  );
  const [autoStartRunId, setAutoStartRunId] = useState<string | null>(null);
  const [pendingTab, setPendingTab] = useState<BrandWorkspaceTab>(initialTab);

  useEffect(() => {
    if (initialRunId) {
      setScreen({ kind: 'project', runId: initialRunId });
      setPendingTab(initialTab);
    } else if (initialScreen === 'new') {
      setScreen({ kind: 'new' });
    }
  }, [initialRunId, initialTab, initialScreen]);

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6 text-white" aria-labelledby="bl-title">
      {screen.kind === 'list' && (
        <ProjectList
          onNew={() => { setAutoStartRunId(null); setScreen({ kind: 'new' }); onRunChange?.(null, 'names'); }}
          onOpen={(runId) => {
            const tab = initialTab === 'influencer' && !influencerEnabled ? 'overview' : initialTab;
            setPendingTab(tab);
            setAutoStartRunId(null);
            setScreen({ kind: 'project', runId });
            onRunChange?.(runId, tab);
          }}
        />
      )}
      {screen.kind === 'new' && (
        <NewBrandForm
          onBack={() => setScreen({ kind: 'list' })}
          onCreated={(runId) => {
            setPendingTab('names');
            setAutoStartRunId(runId);
            setScreen({ kind: 'project', runId });
            onRunChange?.(runId, 'names');
          }}
        />
      )}
      {screen.kind === 'project' && (
        <ProjectView
          key={screen.runId}
          runId={screen.runId}
          autoStart={autoStartRunId === screen.runId}
          onSnapshot={onSnapshot}
          initialTab={pendingTab}
          influencerEnabled={influencerEnabled}
          onCreditsChange={onCreditsChange}
          onBack={() => { setAutoStartRunId(null); setScreen({ kind: 'list' }); onRunChange?.(null, initialTab); }}
        />
      )}
    </section>
  );
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 id="bl-title" className="text-2xl font-semibold">
          Brand Launch
        </h1>
        <p className="mt-1 text-sm text-white/65">Da ideia ao lançamento da sua marca em um único fluxo.</p>
      </div>
      {children}
    </header>
  );
}

/* ───────────── List ───────────── */

function ProjectList({ onNew, onOpen }: { onNew: () => void; onOpen: (runId: string) => void }) {
  const list = useServerFn(listBrandProjectsFn);
  const del = useServerFn(deleteBrandProjectFn);
  const [items, setItems] = useState<ProjectItem[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setItems((await list()).items as ProjectItem[]);
    } catch (e) {
      setError(errMsg(e));
      setItems([]);
    }
  }, [list]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <Header>
        <button type="button" className={btnPrimary} onClick={onNew}>
          <Plus size={16} aria-hidden="true" /> Criar uma marca
        </button>
      </Header>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {items === null ? (
        <p className="flex items-center gap-2 text-sm text-white/60">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Carregando suas marcas…
        </p>
      ) : items.length === 0 ? (
        <div className={`${card} p-8 text-center`}>
          <Sparkles className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
          <h2 className="text-lg font-semibold">Você não precisa saber criar uma marca.</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-white/65">Basta explicar sua ideia. Nós sugerimos nomes e organizamos o lançamento.</p>
          <button type="button" className={`${btnPrimary} mt-5`} onClick={onNew}>
            Criar minha primeira marca
          </button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map(({ project, run, approvedName }) => (
            <li key={project.id} className={`${card} flex flex-col gap-3 p-4`}>
              <div>
                <p className="text-base font-semibold">{approvedName ?? 'Nome ainda não escolhido'}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-white/60">{project.title}</p>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2">
                <RunBadge run={run} approved={!!approvedName} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={btnGhost}
                    aria-label={`Excluir projeto ${project.title}`}
                    onClick={async () => {
                      if (!window.confirm('Excluir este projeto e tudo que foi gerado nele?')) return;
                      try {
                        await del({ data: { id: project.id } });
                        await load();
                      } catch (e) {
                        setError(errMsg(e));
                      }
                    }}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                  {run && (
                    <button type="button" className={btnGhost} onClick={() => onOpen(run.id)}>
                      Abrir
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function RunBadge({ run, approved }: { run: BrandRun | null; approved: boolean }) {
  const label = approved
    ? 'Nome aprovado'
    : run?.status === 'failed'
      ? 'Precisa de atenção'
      : run?.status === 'awaiting_approval'
        ? 'Escolha um nome'
        : 'Em andamento';
  return <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/80">{label}</span>;
}

/* ───────────── New brand form ───────────── */

const STYLE_CHIPS = ['forte', 'minimalista', 'premium', 'divertido', 'acolhedor', 'moderno', 'artesanal', 'tecnológico', 'luxury', 'futurista', 'criativo', 'clássico', 'urbano', 'orgânico', 'corporativo', 'editorial'];
const PERSONALITY_CHIPS = ['sofisticada', 'próxima', 'inovadora', 'ousada', 'confiável', 'editorial', 'sustentável', 'exclusiva'];

function parseCsvTags(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function NewBrandForm({ onBack, onCreated }: { onBack: () => void; onCreated: (runId: string) => void }) {
  const create = useServerFn(createBrandRunFn);
  const [v, setV] = useState<BrandBriefInput>({
    brief: '',
    segment: '',
    specialty: '',
    differential: '',
    audience: '',
    region: '',
    positioning: '',
    priceRange: '',
    style: [],
    desiredPersonality: [],
    requiredWords: [],
    forbiddenWords: [],
    locale: 'pt-BR',
    market: 'BR',
    suggestionCount: NAME_OPTIONS_COUNT,
    checkTrademark: true,
    checkDomains: true,
    generateIdentity: true,
    generateMockups: true,
    generateWebsite: true,
  });
  const [requiredWordsRaw, setRequiredWordsRaw] = useState('');
  const [forbiddenWordsRaw, setForbiddenWordsRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const baseId = findExactBrandingSegment(v.segment ?? '');
    const resolvedId = resolveBusinessSpecialtySegment(baseId, v.specialty ?? '');
    const parsed = brandBriefSchema.safeParse({
      ...v,
      segment: resolvedId ? BRANDING_SEGMENT_PROFILES[resolvedId].label : v.segment,
      requiredWords: parseCsvTags(requiredWordsRaw),
      forbiddenWords: parseCsvTags(forbiddenWordsRaw),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revise os campos.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { runId } = await create({ data: parsed.data });
      onCreated(runId);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const checks: Array<[keyof BrandBriefInput, string]> = [
    ['checkTrademark', 'Pesquisar disponibilidade preliminar no INPI'],
    ['checkDomains', 'Verificar domínios'],
    ['generateIdentity', 'Criar identidade visual'],
    ['generateMockups', 'Criar mockups'],
    ['generateWebsite', 'Montar site automaticamente'],
  ];

  return (
    <>
      <button type="button" className={`${btnGhost} mb-4`} onClick={onBack}>
        <ArrowLeft size={13} aria-hidden="true" /> Voltar
      </button>
      <Header />
      <form onSubmit={submit} className={`${card} space-y-5 p-5`} noValidate>
        <div>
          <p className="mb-1 text-lg font-semibold">Você não precisa saber criar uma marca. Basta explicar sua ideia.</p>
          <label htmlFor="bl-brief" className="mb-1.5 block text-sm font-medium">
            Descreva o negócio que você quer criar
          </label>
          <textarea
            id="bl-brief"
            rows={3}
            maxLength={1200}
            className={field}
            placeholder="Exemplo: Quero criar uma clínica de estética facial premium com atendimento acolhedor e resultados naturais."
            value={v.brief}
            onChange={(e) => setV({ ...v, brief: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <TextField
            id="bl-seg"
            label="Segmento do negócio"
            placeholder="Ex.: Beleza & Estética, Barbearia, Gastronomia..."
            value={v.segment ?? ''}
            onChange={(x) => setV({ ...v, segment: x })}
          />
          <select aria-label="Escolher segmento do catálogo" className={field}
            value={findExactBrandingSegment(v.segment ?? '') ?? ''}
            onChange={e => setV({ ...v, segment: e.target.value ? BRANDING_SEGMENT_PROFILES[e.target.value as BrandingSegmentId].label : '', specialty: '' })}>
            <option value="">Escolher entre os segmentos do catálogo</option>
            <BrandingSegmentOptions optionClassName="bg-[#141418] text-white" />
          </select>
        </div>

        <BusinessSpecialtyFields segmentId={findExactBrandingSegment(v.segment ?? '')} value={v.specialty ?? ''}
          onChange={specialty => setV({ ...v, specialty })} differential={v.differential ?? ''}
          onDifferentialChange={differential => setV({ ...v, differential })} />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="bl-aud" label="Público-alvo (opcional)" value={v.audience ?? ''} onChange={(x) => setV({ ...v, audience: x })} />
          <TextField id="bl-reg" label="Cidade ou região (opcional)" value={v.region ?? ''} onChange={(x) => setV({ ...v, region: x })} />
          <TextField id="bl-pos" label="Posicionamento desejado (opcional)" placeholder="Ex.: Premium acessível, luxo editorial, técnico" value={v.positioning ?? ''} onChange={(x) => setV({ ...v, positioning: x })} />
          <TextField id="bl-price" label="Faixa de preço (opcional)" value={v.priceRange ?? ''} onChange={(x) => setV({ ...v, priceRange: x })} />
          <TextField
            id="bl-req"
            label="Palavras importantes que deseja usar (opcional)"
            placeholder="Separe por vírgula: ex. aura, atelier, casa"
            value={requiredWordsRaw}
            onChange={setRequiredWordsRaw}
          />
          <TextField
            id="bl-forb"
            label="Palavras proibidas (opcional)"
            placeholder="Separe por vírgula: ex. express, center, top"
            value={forbiddenWordsRaw}
            onChange={setForbiddenWordsRaw}
          />
          <div className="grid grid-cols-3 gap-3 sm:col-span-2">
            <div>
              <label htmlFor="bl-loc" className="mb-1.5 block text-sm font-medium">Idioma</label>
              <select id="bl-loc" className={field} value={v.locale} onChange={(e) => setV({ ...v, locale: e.target.value as BrandBriefInput['locale'] })}>
                <option value="pt-BR">Português</option>
                <option value="en-US">English</option>
                <option value="es-ES">Español</option>
              </select>
            </div>
            <div>
              <label htmlFor="bl-mkt" className="mb-1.5 block text-sm font-medium">Mercado</label>
              <select id="bl-mkt" className={field} value={v.market} onChange={(e) => setV({ ...v, market: e.target.value as BrandBriefInput['market'] })}>
                <option value="BR">Brasil</option>
                <option value="US">Estados Unidos</option>
                <option value="LATAM">América Latina</option>
                <option value="EU">Europa</option>
                <option value="GLOBAL">Global</option>
              </select>
            </div>
            <div>
              <label htmlFor="bl-count" className="mb-1.5 block text-sm font-medium">Qtd. sugestões</label>
              <select
                id="bl-count"
                className={field}
                value={v.suggestionCount ?? NAME_OPTIONS_COUNT}
                onChange={(e) => setV({ ...v, suggestionCount: Number(e.target.value) })}
              >
                {[6, 10, 12, 18, 24].map((n) => (
                  <option key={n} value={n}>{n} nomes</option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Personalidade desejada (opcional)</legend>
          <div className="flex flex-wrap gap-2">
            {PERSONALITY_CHIPS.map((p) => {
              const on = (v.desiredPersonality ?? []).includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setV({
                      ...v,
                      desiredPersonality: on
                        ? (v.desiredPersonality ?? []).filter((x) => x !== p)
                        : [...(v.desiredPersonality ?? []), p],
                    })
                  }
                  className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-emerald-400 bg-emerald-500/20 text-white' : 'border-white/15 text-white/70 hover:bg-white/10'}`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Estilo visual (até 8, opcional)</legend>
          <div className="flex flex-wrap gap-2">
            {STYLE_CHIPS.map((s) => {
              const on = (v.style ?? []).includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && (v.style?.length ?? 0) >= 8}
                  onClick={() => setV({ ...v, style: on ? (v.style ?? []).filter((x) => x !== s) : [...(v.style ?? []), s] })}
                  className={`rounded-full border px-3 py-1 text-xs disabled:opacity-40 ${on ? 'border-[#E5484D] bg-[#E5484D]/20 text-white' : 'border-white/15 text-white/70 hover:bg-white/10'}`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">O que devemos fazer?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {checks.map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm text-white/85">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#E5484D]"
                  checked={Boolean(v[key])}
                  onChange={(e) => setV({ ...v, [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-white/50">
            {CREATIVE_AVAILABILITY_DISCLAIMER}
          </p>
        </fieldset>
        {error && (
          <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">
            {error}
          </p>
        )}
        <button type="submit" className={btnPrimary} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
          Criar minha marca
        </button>
      </form>
    </>
  );
}

function TextField({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <input id={id} className={field} value={value} placeholder={placeholder} maxLength={300} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/* ───────────── Project view ───────────── */

type Data = {
  run: BrandRun;
  project: BrandProject | null;
  names: BrandNameOption[];
  trademarkReports: NameTrademarkReport[];
  brandDna: BrandDNA | null;
  brandDnaVersions?: BrandDnaVersionRecord[];
  visualIdentity: VisualIdentity | null;
  mockups: BrandMockup[];
  website: WebsiteProject | null;
  inpiStatus: InpiDatasetStatus;
};

function ProjectView({
  runId,
  initialTab = 'overview',
  onBack,
  influencerEnabled = false,
  onCreditsChange,
  autoStart = false,
  onSnapshot,
}: {
  runId: string;
  autoStart?: boolean;
  onSnapshot?: (data: Data) => void;
  initialTab?: BrandWorkspaceTab;
  onBack: () => void;
  influencerEnabled?: boolean;
  onCreditsChange?: (credits: number) => void;
}) {
  const get = useServerFn(getBrandRunFn);
  const exec = useServerFn(executeBrandRunFn);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<BrandWorkspaceTab>(initialTab);
  const executing = useRef(false);
  const mounted = useRef(false);
  const autoStarted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    setTab(initialTab === 'influencer' && !influencerEnabled ? 'overview' : initialTab);
  }, [initialTab, influencerEnabled]);

  const refresh = useCallback(async () => {
    try {
      const result = (await get({ data: { id: runId } })) as Data;
      if (mounted.current) { setData(result); onSnapshot?.(result); }
    } catch (e) {
      setError(errMsg(e));
    }
  }, [get, runId, onSnapshot]);

  const start = useCallback(async () => {
    if (executing.current) return;
    executing.current = true;
    setError('');
    try {
      await exec({ data: { id: runId } });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      executing.current = false;
      await refresh();
    }
  }, [exec, refresh, runId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Only a newly submitted, confirmed briefing may auto-start. Browsing a saved run is read-only.
  const status = data?.run.status;
  const hasPending = data?.run.steps.some((s) => s.status === 'pending');
  useEffect(() => {
    if (autoStart && !autoStarted.current && (status === 'queued' || (status === 'running' && hasPending && !data?.run.steps.some((s) => s.status === 'processing')))) {
      autoStarted.current = true;
      void start();
    }
  }, [autoStart, status, hasPending, data?.run.steps, start]);

  // Poll the real status while the run is active.
  useEffect(() => {
    if (status !== 'running' && (status !== 'queued' || !autoStart)) return;
    const t = setInterval(() => void refresh(), 1500);
    return () => clearInterval(t);
  }, [status, refresh, autoStart]);

  if (!data) {
    return (
      <>
        <button type="button" className={`${btnGhost} mb-4`} onClick={onBack}><ArrowLeft size={13} aria-hidden="true" /> Voltar</button>
        {error ? <p role="alert" className="text-sm text-red-200">{error}</p> : <p className="text-sm text-white/60">Carregando…</p>}
      </>
    );
  }

  const approved = data.names.find((n) => n.approved);
  const active = data.run.status === 'queued' || data.run.status === 'running';
  const approvedTm = approved?.trademark;
  const availDomain = approved?.domainChecks?.find((d) => d.status === 'available');

  return (
    <>
      <button type="button" className={`${btnGhost} mb-4`} onClick={onBack}><ArrowLeft size={13} aria-hidden="true" /> Voltar</button>
      <Header />
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}

      {(active || data.run.status === 'failed') && <Timeline run={data.run} onRetry={() => void start()} retrying={executing.current} />}

      <div role="tablist" aria-label="Seções da marca" className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {(
          [
            ['overview', 'Visão geral'],
            ['names', 'Nomes'],
            ['trademark', 'Análise INPI'],
            ['dna', 'DNA da marca'],
            ['references', 'Referências'],
            ['identity', 'Identidade visual'],
            ['social15', '15 Artes & Social'],
            ['influencer', 'Influencer IA'],
            ['mockups', 'Mockups'],
            ['website', 'Site'],
            ['brandbook', 'Manual da marca'],
            ['history', 'Histórico'],
            ['connectors', 'Conectores'],
            ['settings', 'Configurações'],
          ] as const
        ).filter(([k]) => k !== 'influencer' || influencerEnabled).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${tab === k ? 'bg-white/15 font-semibold' : 'text-white/65 hover:bg-white/10'}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Info title="Nome escolhido" value={approved?.name ?? 'Ainda não escolhido'} hint={approved ? undefined : 'Abra a aba Nomes para escolher.'} />
          <Info title="Status do projeto" value={statusLabel(data.run.status)} />
          <Info title="Score geral" value={approved ? `${overallScore(approved.scores)}/100` : '—'} hint="Estimativa qualitativa da IA, não uma medição de mercado." />
          <Info
            title="Risco preliminar no INPI"
            value={approvedTm ? riskText(approvedTm.level, approvedTm.baseLoaded) : 'Ainda não consultado'}
            hint={
              approvedTm
                ? `${formatInpiSourceForUser(approvedTm.source)} · ${formatInpiBaseVersionForUser(approvedTm.baseVersion)}`
                : 'Consulte na aba Análise INPI.'
            }
          />
          <Info
            title="Domínio"
            value={availDomain ? `${availDomain.domain} (disponível)` : approved?.domainChecks?.length ? 'Consultado — veja na aba Nomes' : 'Clique no nome para verificar'}
            hint="Consulta RDAP em tempo real (Registro.br / Verisign)."
          />
          <Info
            title="Site da marca"
            value={
              data.website?.published
                ? publishedSiteUrl(data.website.subdomain, data.website.customDomain)
                : data.website
                  ? `Rascunho v${data.website.version} pronto`
                  : 'Ainda não gerado'
            }
            hint={data.website ? 'Edite os blocos, visualize em celular/desktop e publique na aba Site.' : 'Disponível na aba Site.'}
          />
          <p className="text-xs text-white/50 sm:col-span-2">{TRADEMARK_DISCLAIMER}</p>
        </div>
      )}
      {tab === 'names' && <NamesTab data={data} refresh={refresh} onError={setError} />}
      {tab === 'trademark' && (
        <TrademarkTab
          run={data.run}
          names={data.names}
          reports={data.trademarkReports ?? []}
          inpiStatus={data.inpiStatus}
          refresh={refresh}
          onError={setError}
        />
      )}
      {tab === 'dna' && (
        <BrandDnaTab
          run={data.run}
          approvedName={approved}
          dna={data.brandDna ?? null}
          versions={data.brandDnaVersions ?? []}
          refresh={refresh}
          onError={setError}
        />
      )}
      {tab === 'references' && data.project && (
        <ClientPrivateAssetsPanel
          projectId={data.project.id}
          segment={data.brandDna?.segment || data.run.brief.segment}
        />
      )}
      {tab === 'identity' && (
        <VisualIdentityTab
          run={data.run}
          dna={data.brandDna ?? null}
          identity={data.visualIdentity ?? null}
          refresh={refresh}
          onError={setError}
        />
      )}
      {tab === 'social15' &&
        (data.brandDna && data.project ? (
          <SocialCampaign15Studio key={data.project.id} projectId={data.project.id} dna={data.brandDna} brandLogoUrl={data.visualIdentity?.logoProposals?.find((logo) => logo.id === data.visualIdentity?.activeLogoProposalId)?.imageUrl ?? data.visualIdentity?.aiLogoShowcaseUrl} />
        ) : (
          <div className={`${card} p-6 text-center text-sm text-white/65`}>
            Gere o <strong>DNA da marca</strong> primeiro para montar a matriz editável de 15 artes, legendas e
            calendário editorial.
          </div>
        ))}
      {tab === 'influencer' && influencerEnabled && (
        data.brandDna && data.project ? (
          <BrandInfluencerPanel key={data.project.id} projectId={data.project.id} dna={data.brandDna} onClose={() => setTab('overview')} onCreditsChange={onCreditsChange} />
        ) : (
          <div className={`${card} p-6 text-center text-sm text-white/65`}>
            Gere o DNA da marca primeiro para personalizar a sua Influencer IA.
            <button type="button" className={`${btnGhost} mt-3`} onClick={() => setTab('dna')}>Abrir DNA da marca</button>
          </div>
        )
      )}
      {tab === 'mockups' && (
        <MockupsTab
          run={data.run}
          dna={data.brandDna ?? null}
          mockups={data.mockups ?? []}
          refresh={refresh}
          onError={setError}
        />
      )}
      {tab === 'website' && (
        <WebsiteTab
          run={data.run}
          dna={data.brandDna ?? null}
          identity={data.visualIdentity ?? null}
          mockups={data.mockups ?? []}
          website={data.website ?? null}
          refresh={refresh}
          onError={setError}
        />
      )}
      {tab === 'brandbook' && (
        <BrandBookTab
          dna={data.brandDna ?? null}
          identity={data.visualIdentity ?? null}
          mockups={data.mockups ?? []}
        />
      )}
      {tab === 'history' && (
        <div className="space-y-4">
          {data.project && <GenerationTimelinePanel projectId={data.project.id} />}
          <HistoryTab run={data.run} />
        </div>
      )}
      {tab === 'connectors' && <ConnectorHubPanel />}
      {tab === 'settings' && <SettingsTab project={data.project} onDeleted={onBack} onError={setError} />}
    </>
  );
}

function statusLabel(s: BrandRun['status']) {
  return { queued: 'Na fila', running: 'Em andamento', awaiting_approval: 'Aguardando escolha do nome', completed: 'Concluído', failed: 'Falhou — pode retomar' }[s];
}

function Info({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-xs text-white/55">{title}</p>
      <p className="mt-1 text-base font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-white/50">{hint}</p>}
    </div>
  );
}

const STATUS_ICON: Record<StepStatus, React.ReactNode> = {
  pending: <Circle size={16} className="text-white/30" aria-hidden="true" />,
  processing: <Loader2 size={16} className="animate-spin text-[#E5484D]" aria-hidden="true" />,
  completed: <CheckCircle2 size={16} className="text-emerald-400" aria-hidden="true" />,
  failed: <AlertTriangle size={16} className="text-amber-400" aria-hidden="true" />,
  skipped: <MinusCircle size={16} className="text-white/30" aria-hidden="true" />,
};
const STATUS_TEXT: Record<StepStatus, string> = {
  pending: 'pendente', processing: 'em andamento', completed: 'concluída', failed: 'falhou', skipped: 'não executada',
};

function Timeline({ run, onRetry, retrying }: { run: BrandRun; onRetry: () => void; retrying: boolean }) {
  return (
    <div className={`${card} mb-5 p-4`} aria-live="polite">
      <h2 className="mb-3 text-sm font-semibold">Progresso da criação</h2>
      <ol className="space-y-2">
        {run.steps.map((s) => (
          <li key={s.key} className="flex items-start gap-2.5 text-sm">
            <span className="mt-0.5">{STATUS_ICON[s.status]}</span>
            <div className="min-w-0">
              <p className={s.status === 'skipped' || s.status === 'pending' ? 'text-white/50' : 'text-white'}>
                {STEP_LABELS[s.key]} <span className="sr-only">— {STATUS_TEXT[s.status]}</span>
              </p>
              {s.status === 'failed' && s.error && <p className="text-xs text-amber-300">{s.error}</p>}
              {(s.status === 'skipped' || s.status === 'completed') && s.message && s.key !== 'positioning' && (
                <p className="text-xs text-white/45">{s.message}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
      {(run.status === 'failed' || run.status === 'queued' || (run.status === 'running' && !run.steps.some(s => s.status === 'processing'))) && (
        <button type="button" className={`${btnPrimary} mt-4`} onClick={onRetry} disabled={retrying}>
          <RotateCcw size={15} aria-hidden="true" /> Retomar de onde parou
        </button>
      )}
    </div>
  );
}

/* ───────────── Names ───────────── */

function NamesTab({ data, refresh, onError }: { data: Data; refresh: () => Promise<void>; onError: (m: string) => void }) {
  const update = useServerFn(updateNameOptionFn);
  const approve = useServerFn(approveNameFn);
  const regen = useServerFn(regenerateNamesFn);
  const checkDomains = useServerFn(checkNameDomainsFn);
  const [busy, setBusy] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [focus, setFocus] = useState('');

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    onError('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const names = data.names.filter((n) => showHidden || !n.hidden);
  const hiddenCount = data.names.filter((n) => n.hidden).length;
  const refine = (mode: NameRefineMode, positioning?: string) =>
    act(`regen-${mode}`, () => regen({ data: { id: data.run.id, mode, positioning } }));

  if (data.names.length === 0) {
    return (
      <div className={`${card} p-6 text-center text-sm text-white/65`}>
        Os nomes aparecem aqui assim que a etapa “Gerando nomes de marca” terminar.
      </div>
    );
  }

  return (
    <>
      <div className={`${card} mb-4 space-y-3 p-4`}>
        <p className="text-sm font-medium">Quer outras opções?</p>
        <div className="flex flex-wrap gap-2">
          {(['more', 'sophisticated', 'shorter', 'portuguese', 'international'] as const).map((m) => (
            <button key={m} type="button" className={btnGhost} disabled={busy !== null} onClick={() => void refine(m)}>
              {busy === `regen-${m}` && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
              {REFINE_LABELS[m]}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <label htmlFor="bl-focus" className="sr-only">Posicionamento desejado</label>
          <input id="bl-focus" className={field} placeholder="Ou descreva um posicionamento: ex. acessível e jovem" value={focus} maxLength={200} onChange={(e) => setFocus(e.target.value)} />
          <button type="button" className={btnGhost} disabled={busy !== null || focus.trim().length < 3} onClick={() => void refine('positioning', focus.trim())}>
            Gerar
          </button>
        </div>
        {hiddenCount > 0 && (
          <button type="button" className="text-xs text-white/60 underline" onClick={() => setShowHidden(!showHidden)}>
            {showHidden ? 'Esconder nomes ocultados' : `Mostrar ${hiddenCount} nome(s) ocultado(s)`}
          </button>
        )}
      </div>

      <ul className="grid gap-3 md:grid-cols-2">
        {names.map((n) => (
          <li key={n.id} className={`${card} flex flex-col gap-3 p-4 ${n.approved ? 'ring-2 ring-[#E5484D]' : ''} ${n.hidden ? 'opacity-50' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <button
                  type="button"
                  disabled={busy !== null}
                  title="Clique para verificar domínios (.com.br e .com) deste nome"
                  onClick={() => void act(`dom-${n.id}`, () => checkDomains({ data: { runId: data.run.id, nameId: n.id } }))}
                  className="text-left text-xl font-semibold transition hover:text-[#F87171]"
                >
                  {n.name}
                </button>
                <p className="text-xs text-white/55">{n.pronunciation && <>Pronúncia: {n.pronunciation}</>}</p>
              </div>
              <div className="flex gap-1">
                <button type="button" className={btnGhost} aria-pressed={n.favorite} aria-label={n.favorite ? `Desfavoritar ${n.name}` : `Favoritar ${n.name}`}
                  onClick={() => void act(n.id, () => update({ data: { id: n.id, favorite: !n.favorite } }))}>
                  <Heart size={13} className={n.favorite ? 'fill-[#E5484D] text-[#E5484D]' : ''} aria-hidden="true" />
                </button>
                <button type="button" className={btnGhost} aria-label={n.hidden ? `Reexibir ${n.name}` : `Ocultar ${n.name}`}
                  onClick={() => void act(n.id, () => update({ data: { id: n.id, hidden: !n.hidden } }))}>
                  <EyeOff size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="text-sm text-white/80">{n.rationale}</p>
            {(n.meaning || n.concept) && (
              <p className="text-xs text-white/65">
                <strong className="text-white/85">Significado / Conceito:</strong> {n.meaning || n.concept}
              </p>
            )}
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {n.pronunciationEase && (
                <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-white/75">
                  Pronúncia: {n.pronunciationEase === 'alta' ? 'Fácil' : n.pronunciationEase === 'media' ? 'Moderada' : 'Complexa'}
                </span>
              )}
              {n.genericRisk && (
                <span
                  className={`rounded-full border px-2 py-0.5 ${
                    n.genericRisk === 'baixo'
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                      : n.genericRisk === 'alto'
                        ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                        : 'border-white/15 bg-white/5 text-white/75'
                  }`}
                >
                  Risco genérico: {n.genericRisk}
                </span>
              )}
              {n.availabilityStatus !== 'verified_external' && (
                <span className="rounded-full border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 text-sky-200">
                  Sugestão criativa (sem consulta externa)
                </span>
              )}
            </div>
            {n.spellingVariations && n.spellingVariations.length > 0 && (
              <p className="text-xs text-white/60">
                <strong className="text-white/80">Variações de escrita:</strong> {n.spellingVariations.join(' · ')}
              </p>
            )}
            {n.sloganSuggestions && n.sloganSuggestions.length > 0 && (
              <div className="rounded-lg bg-black/20 p-2 text-xs text-white/70">
                <strong className="text-white/85">Sugestões de slogan:</strong>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {n.sloganSuggestions.slice(0, 2).map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
            {n.personality.length > 0 && (
              <p className="flex flex-wrap gap-1.5">
                {n.personality.map((p) => <span key={p} className="rounded-full bg-white/10 px-2 py-0.5 text-[11px]">{p}</span>)}
              </p>
            )}
            <dl className="grid grid-cols-3 gap-2 text-center text-xs">
              <Score label="Diferenciação" v={n.scores.differentiation} />
              <Score label="Memorabilidade" v={n.scores.memorability} />
              <Score label="Adequação" v={n.scores.segmentFit} />
            </dl>
            <p className="text-[11px] text-white/45">Scores são estimativas da IA, úteis para comparar opções entre si.</p>
            <p className="text-xs text-white/65">
              <strong className="text-white/80">Riscos linguísticos:</strong>{' '}
              {n.linguisticRisks.length ? n.linguisticRisks.join('; ') : 'Nenhum identificado pela IA (não é garantia).'}
            </p>

            {/* Domínios (RDAP em tempo real) */}
            <div className="space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-white/80">Domínios:</strong>
                <button
                  type="button"
                  className={btnGhost}
                  disabled={busy !== null}
                  onClick={() => void act(`dom-${n.id}`, () => checkDomains({ data: { runId: data.run.id, nameId: n.id } }))}
                >
                  {busy === `dom-${n.id}` ? (
                    <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Globe size={11} aria-hidden="true" />
                  )}
                  {n.domainChecks?.length ? 'Reverificar domínios' : 'Verificar domínios'}
                </button>
              </div>
              {n.domainChecks && n.domainChecks.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {(() => {
                    const freeDomains = n.domainChecks.filter((d) => d.status === 'available');
                    if (freeDomains.length === 0) {
                      return (
                        <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-white/55">
                          Nenhum domínio .com/.com.br liberado
                        </span>
                      );
                    }
                    return freeDomains.map((d) => (
                      <span
                        key={d.domain}
                        title={`${d.source}${d.detail ? ` · ${d.detail}` : ''}`}
                        className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-200"
                      >
                        {d.domain} · Liberado
                      </span>
                    ));
                  })()}
                </div>
              ) : (
                n.domainSuggestions.length > 0 && (
                  <p className="text-white/55">
                    Sugestões: {n.domainSuggestions.join(', ')} <span className="text-white/40">(clique no nome para consultar)</span>
                  </p>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
              <strong className="text-white/80">INPI:</strong>
              {n.trademark ? (
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${riskBadgeClass(n.trademark.level)}`}>
                  {riskText(n.trademark.level, n.trademark.baseLoaded)}
                  {n.trademark.baseLoaded && n.trademark.matchCount > 0 ? ` (${n.trademark.matchCount} similar(es))` : ''}
                </span>
              ) : (
                <span className="text-white/50">ainda não consultado.</span>
              )}
            </div>
            <div className="mt-auto">
              {n.approved ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300"><Check size={15} aria-hidden="true" /> Nome aprovado</span>
              ) : (
                <button type="button" className={btnPrimary} disabled={busy !== null}
                  onClick={() => void act(`ap-${n.id}`, () => approve({ data: { runId: data.run.id, nameId: n.id } }))}>
                  Aprovar este nome
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Score({ label, v }: { label: string; v: number }) {
  return (
    <div className="rounded-lg bg-black/25 p-2">
      <dt className="text-[10px] text-white/55">{label}</dt>
      <dd className="text-base font-semibold">{v}</dd>
    </div>
  );
}
