import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Loader2,
  Rocket,
  SlidersHorizontal,
} from 'lucide-react';
import { BrandMarkIcon } from './brand-mark-icon';
import {
  STEP_LABELS,
  TRADEMARK_DISCLAIMER,
  brandBriefSchema,
  type BrandNameOption,
  type BrandProject,
  type BrandRun,
  type NameRefineMode,
} from '@/lib/brand-launch/domain';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandMockup } from '@/lib/brand-launch/mockups';
import type { InpiDatasetStatus, NameTrademarkReport } from '@/lib/brand-launch/trademark-search';
import type { VisualIdentity } from '@/lib/brand-launch/visual-identity';
import {
  WEBSITE_THEMES,
  WEBSITE_THEME_LABELS,
  exportWebsiteHtml,
  publishedSiteUrl,
  type WebsiteProject,
  type WebsiteTheme,
} from '@/lib/brand-launch/website';
import { downloadBrandKitZip } from '@/lib/brand-launch/brand-kit-zip';
import {
  approveNameFn,
  checkNameDomainsFn,
  createBrandRunFn,
  editWebsiteChatFn,
  executeBrandRunFn,
  generateBrandDnaFn,
  generateMockupsFn,
  generateVisualIdentityFn,
  generateWebsiteFn,
  getBrandRunFn,
  launchDirectBrandNameFn,
  listBrandProjectsFn,
  publishWebsiteFn,
  regenerateNamesFn,
  updateWebsiteFn,
} from '@/lib/brand-launch/brand-launch.functions';
import { riskBadgeClass, riskText } from './trademark-tab';
import { BrandLaunchWorkspace } from './brand-launch-workspace';

type RunData = {
  run: BrandRun;
  project: BrandProject | null;
  names: BrandNameOption[];
  trademarkReports: NameTrademarkReport[];
  brandDna: BrandDNA | null;
  visualIdentity: VisualIdentity | null;
  mockups: BrandMockup[];
  website: WebsiteProject | null;
  inpiStatus: InpiDatasetStatus;
};

type ProjectItem = { project: BrandProject; run: BrandRun | null; approvedName: string | null };

const STARTER_CARDS = [
  {
    tag: 'MODA & FITNESS',
    title: 'Marca Fitness Feminina',
    desc: 'Estética premium, minimalista e forte para mulheres de 25 a 40 anos.',
    prompt: 'Marca de roupas fitness femininas premium, minimalista e forte para mulheres de 25 a 40 anos',
  },
  {
    tag: 'GASTRONOMIA',
    title: 'Cafeteria Artesanal',
    desc: 'Torra própria, identidade moderna e experiência acolhedora.',
    prompt: 'Cafeteria artesanal moderna com torra própria e design minimalista',
  },
  {
    tag: 'TECH & SAAS',
    title: 'SaaS Financeiro com IA',
    desc: 'Plataforma inteligente de gestão de caixa e cobranças para PMEs.',
    prompt: 'SaaS de gestão financeira com inteligência artificial para pequenas empresas brasileiras',
  },
  {
    tag: 'BELEZA & SKINCARE',
    title: 'Skincare Botânico',
    desc: 'Cosméticos limpos, veganos e sofisticados com ativos da natureza.',
    prompt: 'Marca de skincare botânico vegano, clean beauty, embalagem sofisticada e minimalista',
  },
  {
    tag: 'SAÚDE & CLÍNICAS',
    title: 'Clínica & Bem-estar',
    desc: 'Atendimento humanizado, arquitetura clean e posicionamento de referência.',
    prompt: 'Clínica moderna de saúde, estética e bem-estar com atendimento humanizado e visual minimalista',
  },
];

function svgUri(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type BrandLaunchChatFlowProps = {
  embedded?: boolean;
  externalPrompt?: { id: number; text: string };
  onClose?: () => void;
};

/**
 * Manus-style 1-click conversational Brand Launch experience.
 * Clean, zero clutter: user drops their brand idea in the chat → AI generates names + domains/INPI →
 * 1 click on any name launches Brand DNA + SVG Logo + Mockups + Website right inside the chat!
 */
export function BrandLaunchChatFlow({ embedded = false, externalPrompt, onClose }: BrandLaunchChatFlowProps) {
  const createRun = useServerFn(createBrandRunFn);
  const launchDirect = useServerFn(launchDirectBrandNameFn);
  const execRun = useServerFn(executeBrandRunFn);
  const getRun = useServerFn(getBrandRunFn);
  const listProjects = useServerFn(listBrandProjectsFn);
  const regenNames = useServerFn(regenerateNamesFn);
  const checkDomains = useServerFn(checkNameDomainsFn);
  const approveName = useServerFn(approveNameFn);
  const genDna = useServerFn(generateBrandDnaFn);
  const genIdentity = useServerFn(generateVisualIdentityFn);
  const genMockups = useServerFn(generateMockupsFn);
  const genWebsite = useServerFn(generateWebsiteFn);
  const updateSite = useServerFn(updateWebsiteFn);
  const editSiteChat = useServerFn(editWebsiteChatFn);
  const publishSite = useServerFn(publishWebsiteFn);

  const [advancedMode, setAdvancedMode] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [startMode, setStartMode] = useState<'segment' | 'direct_name'>('segment');
  const [directName, setDirectName] = useState('');
  const [directSegment, setDirectSegment] = useState('');
  const [customSegmentOpen, setCustomSegmentOpen] = useState(false);
  const [customSegmentText, setCustomSegmentText] = useState('');
  const [sitePreviewDevice, setSitePreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [siteChatInput, setSiteChatInput] = useState('');
  const [siteEditBusy, setSiteEditBusy] = useState(false);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [runId, setRunId] = useState<string | null>(null);
  const [data, setData] = useState<RunData | null>(null);

  const [input, setInput] = useState('');
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [checkingDomainId, setCheckingDomainId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const lastExternalPromptId = useRef(0);

  const loadHistory = useCallback(async () => {
    try {
      const res = await listProjects();
      setProjects(res.items as ProjectItem[]);
    } catch {
      // Ignore silent load errors
    }
  }, [listProjects]);

  const refreshRun = useCallback(
    async (id: string) => {
      const res = (await getRun({ data: { id } })) as RunData;
      setData(res);
      return res;
    },
    [getRun],
  );

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [data?.names.length, data?.brandDna?.version, data?.visualIdentity?.version, data?.website?.version, busyLabel]);

  /** Builds DNA → 6 SVG Logos → 8 Mockups → Website for a given approved run in 1 continuous pass. */
  const buildAllAssetsForRun = useCallback(
    async (targetRunId: string, nameLabel: string) => {
      setBusyLabel(`Criando Brand DNA de ${nameLabel}…`);
      await genDna({ data: { id: targetRunId } });
      await refreshRun(targetRunId);

      setBusyLabel(`Gerando 6 logos vetoriais em SVG para ${nameLabel}…`);
      await genIdentity({ data: { id: targetRunId } });
      await refreshRun(targetRunId);

      setBusyLabel(`Criando 8 mockups profissionais de ${nameLabel}…`);
      await genMockups({ data: { id: targetRunId } });
      await refreshRun(targetRunId);

      setBusyLabel(`Montando o site de agência de ${nameLabel}…`);
      await genWebsite({ data: { id: targetRunId } });
      await refreshRun(targetRunId);
      void loadHistory();
    },
    [genDna, genIdentity, genMockups, genWebsite, loadHistory, refreshRun],
  );

  /** 1-click launch when user already has their own brand name. */
  const startFromDirectName = useCallback(
    async (rawName: string, rawSegment?: string) => {
      const cleanName = rawName.trim();
      if (cleanName.length < 2) {
        setError('Informe o nome da sua marca (pelo menos 2 letras).');
        return;
      }
      setError('');
      setNotice('');
      setBusyLabel(`Consultando INPI e domínios para "${cleanName}"…`);
      try {
        const res = await launchDirect({ data: { brandName: cleanName, segment: rawSegment?.trim() || undefined } });
        setRunId(res.runId);
        setHistoryOpen(false);
        await refreshRun(res.runId);
        await buildAllAssetsForRun(res.runId, res.brandName);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Não foi possível criar a marca agora.');
      } finally {
        setBusyLabel(null);
      }
    },
    [buildAllAssetsForRun, launchDirect, refreshRun],
  );

  /** Starts a brand-new 1-click run from a single chat prompt (works with any segment or short idea). */
  const startFromPrompt = useCallback(
    async (rawPrompt: string) => {
      const clean = rawPrompt.trim();
      if (clean.length < 2) {
        setError('Digite o nome da marca ou o segmento do negócio para começar.');
        return;
      }
      const normalizedBrief =
        clean.length < 10 ? `Marca própria moderna e diferenciada no segmento de ${clean}` : clean;
      setError('');
      setNotice('');
      setInput('');
      setCustomSegmentOpen(false);
      setCustomSegmentText('');
      setBusyLabel('Entendendo sua ideia e gerando 10 nomes + domínios + INPI…');
      try {
        const brief = brandBriefSchema.parse({ brief: normalizedBrief });
        const { runId: createdRunId } = await createRun({ data: brief });
        setRunId(createdRunId);
        setHistoryOpen(false);
        await refreshRun(createdRunId);
        await execRun({ data: { id: createdRunId } });
        await refreshRun(createdRunId);
        void loadHistory();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Não foi possível criar a marca agora.');
      } finally {
        setBusyLabel(null);
      }
    },
    [createRun, execRun, loadHistory, refreshRun],
  );

  const handleSwitchSiteTheme = useCallback(
    async (theme: WebsiteTheme) => {
      if (!runId || siteEditBusy || busyLabel) return;
      setSiteEditBusy(true);
      setError('');
      try {
        await updateSite({ data: { id: runId, theme } });
        await refreshRun(runId);
        setNotice(`Template alterado para ${WEBSITE_THEME_LABELS[theme]} em 1 clique!`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao trocar template do site.');
      } finally {
        setSiteEditBusy(false);
      }
    },
    [busyLabel, refreshRun, runId, siteEditBusy, updateSite],
  );

  const handleSiteChatEdit = useCallback(
    async (rawInstruction: string) => {
      const instruction = rawInstruction.trim();
      if (!runId || !instruction || siteEditBusy || busyLabel) return;
      setSiteEditBusy(true);
      setError('');
      setSiteChatInput('');
      setInput('');
      try {
        const res = await editSiteChat({ data: { id: runId, instruction } });
        await refreshRun(runId);
        setNotice(res.summary || 'Site atualizado ao vivo!');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Não foi possível editar o site agora.');
      } finally {
        setSiteEditBusy(false);
      }
    },
    [busyLabel, editSiteChat, refreshRun, runId, siteEditBusy],
  );

  const submitPromptText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || busyLabel) return;

      // Always start a fresh brand if there is no active run, no names yet, or the previous run errored.
      if (!runId || !data || data.names.length === 0 || Boolean(error)) {
        await startFromPrompt(text);
        return;
      }

      // If the brand's website is already generated, chat edits the website live!
      if (data.website) {
        await handleSiteChatEdit(text);
        return;
      }

      setError('');
      setNotice('');
      setInput('');
      const lower = text.toLowerCase();
      const mode: NameRefineMode = /curto|pequeno/.test(lower)
        ? 'shorter'
        : /sofistic|luxo|premium/.test(lower)
          ? 'sophisticated'
          : /portugu/.test(lower)
            ? 'portuguese'
            : /internacional|ingl[eê]s|global/.test(lower)
              ? 'international'
              : 'positioning';

      setBusyLabel('Gerando novas opções de nomes no chat…');
      try {
        await regenNames({
          data: { id: runId, mode, positioning: mode === 'positioning' ? text : undefined },
        });
        await refreshRun(runId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao gerar novas opções.');
      } finally {
        setBusyLabel(null);
      }
    },
    [busyLabel, data, error, handleSiteChatEdit, refreshRun, regenNames, runId, startFromPrompt],
  );

  useEffect(() => {
    if (!externalPrompt || externalPrompt.id <= lastExternalPromptId.current) return;
    if (!externalPrompt.text.trim()) return;
    lastExternalPromptId.current = externalPrompt.id;
    void submitPromptText(externalPrompt.text);
  }, [externalPrompt, submitPromptText]);

  if (advancedMode) {
    return (
      <div className={embedded ? 'max-h-[72vh] w-full overflow-y-auto px-1 pt-1' : 'mx-auto w-full max-w-5xl px-4 pt-3'}>
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={() => setAdvancedMode(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
          >
            ← Voltar para o Chat rápido
          </button>
        </div>
        <BrandLaunchWorkspace />
      </div>
    );
  }

  /** Conversational follow-up in the chat box when a run is already open. */
  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPromptText(input);
  };

  /** 1-CLICK MAGIC: approves name → generates Brand DNA → Logo SVG → 8 Mockups → Website automatically! */
  const handleOneClickLaunch = async (nameId: string, nameLabel: string) => {
    if (!runId || busyLabel) return;
    setError('');
    setNotice('');
    try {
      setBusyLabel(`Aprovando "${nameLabel}"…`);
      await approveName({ data: { runId, nameId } });
      await buildAllAssetsForRun(runId, nameLabel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro durante a criação automática da marca.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleCheckDomain = async (nameId: string) => {
    if (!runId || checkingDomainId) return;
    setCheckingDomainId(nameId);
    try {
      await checkDomains({ data: { runId, nameId } });
      await refreshRun(runId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível verificar domínios agora.');
    } finally {
      setCheckingDomainId(null);
    }
  };

  const handlePublish = async () => {
    if (!runId || busyLabel) return;
    setBusyLabel('Publicando site…');
    try {
      const pub = await publishSite({ data: { id: runId } });
      await refreshRun(runId);
      setNotice(`Site publicado ao vivo em /site/${pub.subdomain} (${publishedSiteUrl(pub.subdomain, pub.customDomain)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao publicar.');
    } finally {
      setBusyLabel(null);
    }
  };

  const approved = data?.names.find((n) => n.approved);
  const visibleNames = (data?.names ?? []).filter((n) => !n.hidden);

  return (
    <div
      className={
        embedded
          ? 'flex w-full flex-col text-white'
          : 'mx-auto flex h-[calc(100dvh-4.5rem)] w-full max-w-4xl flex-col px-4 py-3 text-white'
      }
    >
      {/* Slim top bar — Manus style */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-white">
            <BrandMarkIcon size={15} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <strong className="text-sm font-semibold">Criar Marca</strong>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/75">
                1 clique
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {projects.length > 0 && (
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/80 hover:bg-white/10"
            >
              <FolderOpen size={13} aria-hidden="true" />
              Minhas marcas ({projects.length})
            </button>
          )}
          {runId && (
            <button
              type="button"
              onClick={() => {
                setRunId(null);
                setData(null);
                setError('');
                setNotice('');
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/80 hover:bg-white/10"
            >
              + Nova marca
            </button>
          )}
          <button
            type="button"
            onClick={() => setAdvancedMode(true)}
            title="Abrir painel completo (INPI, Editor de Site, API e Webhooks)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/70 hover:bg-white/10"
          >
            <SlidersHorizontal size={12} aria-hidden="true" /> Painel completo
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/70 hover:bg-white/10"
            >
              Fechar
            </button>
          )}
        </div>
      </div>

      {/* Collapsible recent projects drawer */}
      {historyOpen && (
        <div className="mb-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
          <p className="mb-2 text-xs font-medium text-white/60">Retomar marca recente:</p>
          <div className="flex flex-wrap gap-2">
            {projects.map((p) =>
              p.run ? (
                <button
                  key={p.project.id}
                  type="button"
                  onClick={async () => {
                    setRunId(p.run!.id);
                    setHistoryOpen(false);
                    await refreshRun(p.run!.id);
                  }}
                  className="rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-left text-xs hover:border-white/30"
                >
                  <strong className="block text-white">{p.approvedName ?? 'Sem nome aprovado'}</strong>
                  <span className="line-clamp-1 max-w-[200px] text-[11px] text-white/55">{p.project.title}</span>
                </button>
              ) : null,
            )}
          </div>
        </div>
      )}

      {/* Main Manus-style chat timeline (uses parent thread scroll when embedded) */}
      <div className={embedded ? 'space-y-4' : 'flex-1 space-y-5 overflow-y-auto pr-1'}>
        {!data && !busyLabel ? (
          <div className="flex flex-col items-center justify-center py-3 text-center sm:py-5">
            <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] text-white">
              <BrandMarkIcon size={21} />
            </span>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              Qual marca você quer criar hoje?
            </h1>
            <p className="mt-1 max-w-lg text-xs text-white/60 sm:text-sm">
              Comece pelo <strong>segmento</strong> (gero 10 nomes) ou digite o <strong>nome da sua marca</strong> para
              gerar tudo em 1 clique.
            </p>

            {/* Clean 2-mode pill toggle: Segmento vs Nome próprio */}
            <div className="mt-4 inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStartMode('segment');
                  setError('');
                }}
                className={`rounded-lg px-3.5 py-1.5 font-medium transition ${
                  startMode === 'segment' ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                }`}
              >
                Sugerir nomes por segmento
              </button>
              <button
                type="button"
                onClick={() => {
                  setStartMode('direct_name');
                  setError('');
                }}
                className={`rounded-lg px-3.5 py-1.5 font-medium transition ${
                  startMode === 'direct_name' ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                }`}
              >
                Já tenho o nome da marca
              </button>
            </div>

            {startMode === 'direct_name' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void startFromDirectName(directName, directSegment);
                }}
                className="mt-4 w-full max-w-md space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left"
              >
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-white/70" htmlFor="bl-direct-name">
                    Nome da marca *
                  </label>
                  <input
                    id="bl-direct-name"
                    value={directName}
                    onChange={(e) => setDirectName(e.target.value)}
                    placeholder="Ex.: Veloce Fit, Café Nômade, Aura Lab…"
                    className="w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-white/70" htmlFor="bl-direct-seg">
                    Segmento ou estilo (opcional)
                  </label>
                  <input
                    id="bl-direct-seg"
                    value={directSegment}
                    onChange={(e) => setDirectSegment(e.target.value)}
                    placeholder="Ex.: Roupas fitness femininas premium, minimalista"
                    className="w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={directName.trim().length < 2}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-40"
                >
                  <Rocket size={13} aria-hidden="true" /> Criar marca completa em 1 clique (INPI + Logo + Site)
                </button>
              </form>
            ) : (
              <div className="mt-4 w-full space-y-3">
                <div className="grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                  {STARTER_CARDS.map((card) => (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => void startFromPrompt(card.prompt)}
                      className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 transition hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.06]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/75">
                            {card.tag}
                          </span>
                          <ArrowUp
                            size={14}
                            className="rotate-45 text-white/30 transition group-hover:text-white"
                            aria-hidden="true"
                          />
                        </div>
                        <strong className="mt-2 block text-sm font-semibold text-white">{card.title}</strong>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/60">{card.desc}</p>
                      </div>
                    </button>
                  ))}

                  {/* 6th card: Outro segmento (qualquer negócio!) */}
                  <button
                    type="button"
                    onClick={() => setCustomSegmentOpen((v) => !v)}
                    className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 ${
                      customSegmentOpen
                        ? 'border-white/40 bg-white/[0.08]'
                        : 'border-dashed border-white/20 bg-white/[0.02] hover:border-white/35 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white">
                          OUTRO SEGMENTO
                        </span>
                        <ArrowUp
                          size={14}
                          className="rotate-45 text-white/40 transition group-hover:text-white"
                          aria-hidden="true"
                        />
                      </div>
                      <strong className="mt-2 block text-sm font-semibold text-white">Qualquer outro negócio</strong>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/60">
                        Pet shop, advocacia, imobiliária, arquitetura, loja, infoproduto…
                      </p>
                    </div>
                  </button>
                </div>

                {customSegmentOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void startFromPrompt(customSegmentText);
                    }}
                    className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white/[0.04] p-3 text-left sm:flex-row"
                  >
                    <input
                      value={customSegmentText}
                      onChange={(e) => setCustomSegmentText(e.target.value)}
                      placeholder="Descreva seu segmento (ex.: escritório de arquitetura minimalista em Curitiba)…"
                      autoFocus
                      className="flex-1 rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={customSegmentText.trim().length < 2}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-40"
                    >
                      Gerar 10 nomes <ArrowUp size={13} className="rotate-45" aria-hidden="true" />
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* User's prompt bubble */}
            {data && (
              <div className="flex justify-end">
                <div className="max-w-xl rounded-2xl rounded-tr-sm bg-[#E5484D]/20 px-4 py-2.5 text-sm text-white ring-1 ring-[#E5484D]/35">
                  {data.run.brief.brief}
                </div>
              </div>
            )}

            {/* Live progress pill (Manus-style) */}
            {busyLabel && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/90">
                <Loader2 size={16} className="animate-spin text-[#E5484D]" aria-hidden="true" />
                <span>{busyLabel}</span>
              </div>
            )}

            {/* Error / Notice */}
            {error && (
              <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
                {error}
              </p>
            )}
            {notice && (
              <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                {notice}
              </p>
            )}

            {/* Step 1: Compact name cards inside the chat (1-click to launch everything!) */}
            {data && visibleNames.length > 0 && !approved && (
              <div className="space-y-3">
                <p className="text-sm text-white/85">
                  Criei <strong>{visibleNames.length} nomes</strong> para sua marca. Clique em um nome para checar
                  domínio ou clique em <strong>“Criar tudo →”</strong> para gerar DNA, logo, mockups e site em 1 clique:
                </p>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {visibleNames.map((n) => (
                    <div
                      key={n.id}
                      className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 transition hover:border-white/20"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCheckDomain(n.id)}
                          title="Clique para verificar .com.br e .com via RDAP"
                          className="text-left text-base font-semibold text-white hover:text-[#F87171]"
                        >
                          {n.name}
                        </button>
                        <button
                          type="button"
                          disabled={busyLabel !== null}
                          onClick={() => void handleOneClickLaunch(n.id, n.name)}
                          className="shrink-0 rounded-lg bg-[#E5484D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#d13b40] disabled:opacity-50"
                        >
                          Criar tudo →
                        </button>
                      </div>
                      <p className="line-clamp-2 text-xs text-white/65">{n.rationale}</p>

                      {/* Domain + INPI inline pills */}
                      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-[10px]">
                        {n.domainChecks && n.domainChecks.length > 0 ? (
                          n.domainChecks.slice(0, 2).map((d) => (
                            <span
                              key={d.domain}
                              className={`rounded-full border px-2 py-0.5 font-medium ${
                                d.status === 'available'
                                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                                  : d.status === 'registered'
                                    ? 'border-red-400/35 bg-red-500/15 text-red-200'
                                    : 'border-white/15 bg-white/10 text-white/65'
                              }`}
                            >
                              {d.domain} · {d.status === 'available' ? 'Livre' : d.status === 'registered' ? 'Ocupado' : '?'}
                            </span>
                          ))
                        ) : (
                          <button
                            type="button"
                            disabled={checkingDomainId === n.id}
                            onClick={() => void handleCheckDomain(n.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-white/70 hover:bg-white/10"
                          >
                            {checkingDomainId === n.id ? <Loader2 size={10} className="animate-spin" /> : <Globe size={10} />}
                            Ver domínios
                          </button>
                        )}
                        {n.trademark && (
                          <span className={`rounded-full border px-2 py-0.5 font-medium ${riskBadgeClass(n.trademark.level)}`}>
                            INPI: {riskText(n.trademark.level, n.trademark.baseLoaded)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Quick 1-click refine chips */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-white/45">Quer mais opções?</span>
                  {(
                    [
                      ['more', '+10 novas opções'],
                      ['shorter', 'Mais curtos'],
                      ['sophisticated', 'Mais sofisticados'],
                      ['portuguese', 'Em português'],
                      ['international', 'Internacionais'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={busyLabel !== null}
                      onClick={async () => {
                        if (!runId) return;
                        setError('');
                        setBusyLabel(`Gerando nomes (${label.toLowerCase()})…`);
                        try {
                          await regenNames({ data: { id: runId, mode } });
                          await refreshRun(runId);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Não foi possível gerar mais nomes agora.');
                        } finally {
                          setBusyLabel(null);
                        }
                      }}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/75 hover:bg-white/10"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 2: Brand launched! Innovative Studio Bento Showcase right in the chat */}
            {data && approved && (
              <div className="space-y-4">
                {/* Live completion header + sleek step pills */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/20 bg-gradient-to-r from-emerald-500/[0.08] via-white/[0.03] to-transparent px-4 py-3">
                  <div className="flex items-center gap-2 text-sm text-emerald-200">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>
                      Marca <strong className="text-white">{approved.name}</strong> criada com sucesso
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 text-[10px]">
                    {(['Brand DNA', 'Logos SVG', 'Mockups Nano Banana', 'Site'] as const).map((pill) => (
                      <span
                        key={pill}
                        className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-white/75"
                      >
                        ✓ {pill}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Bento Grid: Vector Logo + Nano Banana 3D Showcase + Palette & DNA */}
                {data.visualIdentity && data.brandDna && (
                  <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-white/45">Identidade Visual &amp; Brand DNA</p>
                        <h2 className="text-lg font-semibold tracking-tight">
                          {data.brandDna.name}{' '}
                          {data.brandDna.slogan && (
                            <span className="text-xs font-normal italic text-white/60">— “{data.brandDna.slogan}”</span>
                          )}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            data.visualIdentity!.logos.primary.svg,
                            `${data.brandDna!.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-logo.svg`,
                            'image/svg+xml;charset=utf-8',
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                      >
                        <Download size={12} aria-hidden="true" /> Baixar Logo SVG
                      </button>
                    </div>

                    <div className={`grid gap-3 ${data.visualIdentity.aiLogoShowcaseUrl ? 'sm:grid-cols-3' : 'sm:grid-cols-[1.35fr_1fr]'}`}>
                      <div className="relative flex h-40 items-center justify-center rounded-xl bg-white p-4">
                        <span className="absolute left-2.5 top-2 rounded-md bg-black/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-black/60">
                          Vetor SVG
                        </span>
                        <img
                          src={svgUri(data.visualIdentity.logos.primary.svg)}
                          alt={data.brandDna.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>

                      {data.visualIdentity.aiLogoShowcaseUrl && (
                        <div className="relative h-40 overflow-hidden rounded-xl border border-white/12 bg-black">
                          <span className="absolute left-2.5 top-2 z-10 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/90 backdrop-blur">
                            Nano Banana 3D
                          </span>
                          <img
                            src={data.visualIdentity.aiLogoShowcaseUrl}
                            alt={`Apresentação 3D ${data.brandDna.name}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}

                      <div className="flex flex-col justify-between rounded-xl border border-white/8 bg-black/35 p-3 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                          {data.visualIdentity.primaryPalette.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              title="Clique para copiar cor HEX"
                              onClick={() => {
                                void navigator.clipboard?.writeText(c.hex);
                                setNotice(`Cor ${c.hex} copiada!`);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] hover:bg-white/10"
                            >
                              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: c.hex }} />
                              {c.hex}
                            </button>
                          ))}
                        </div>
                        <p className="mt-2 text-white/75">
                          Fontes: <strong>{data.visualIdentity.typography.headings}</strong> /{' '}
                          <strong>{data.visualIdentity.typography.body}</strong>
                        </p>
                        <p className="mt-1 line-clamp-2 text-white/55">{data.brandDna.positioning}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Photorealistic Nano Banana + Vector Mockups Gallery */}
                {data.mockups.length > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-white/85">
                        Mockups da marca ({data.mockups.length} aplicações)
                      </p>
                      <button
                        type="button"
                        onClick={() => setAdvancedMode(true)}
                        className="text-xs text-white/70 underline-offset-2 hover:text-white hover:underline"
                      >
                        Ver todos &amp; baixar PNG/JPG →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {[...data.mockups]
                        .sort((a, b) => Number(Boolean(b.aiImageUrl)) - Number(Boolean(a.aiImageUrl)))
                        .slice(0, 4)
                        .map((m) => (
                          <div key={m.id} className="group relative overflow-hidden rounded-xl border border-white/10 bg-black/30">
                            {m.aiImageUrl && (
                              <span className="absolute left-1.5 top-1.5 z-10 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-medium text-white/90 backdrop-blur">
                                Nano Banana
                              </span>
                            )}
                            <img
                              src={m.aiImageUrl ?? svgUri(m.svg)}
                              alt={m.label}
                              className="aspect-[3/2] w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <p className="truncate px-2 py-1.5 text-[10px] text-white/75">{m.label}</p>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Live Interactive Website Mini-Browser Preview + 1-Click Publish & ZIP Kit */}
                {data.website && (
                  <div className="overflow-hidden rounded-2xl border border-white/12 bg-white/[0.03]">
                    {/* Browser chrome bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/40 px-3.5 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex gap-1" aria-hidden="true">
                          <span className="h-2 w-2 rounded-full bg-white/20" />
                          <span className="h-2 w-2 rounded-full bg-white/20" />
                          <span className="h-2 w-2 rounded-full bg-white/20" />
                        </span>
                        <span className="rounded-md bg-white/[0.06] px-2.5 py-0.5 font-mono text-[11px] text-white/75">
                          {data.website.published
                            ? `/site/${data.website.subdomain}`
                            : `${data.website.subdomain}.clauthor.site`}
                        </span>
                        {data.website.heroImageCredit && (
                          <span className="hidden rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200 sm:inline">
                            {data.website.heroImageCredit}
                          </span>
                        )}
                      </div>
                      <div className="inline-flex rounded-lg border border-white/10 bg-black/40 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setSitePreviewDevice('desktop')}
                          className={`rounded-md px-2 py-0.5 ${
                            sitePreviewDevice === 'desktop' ? 'bg-white text-black font-semibold' : 'text-white/60 hover:text-white'
                          }`}
                        >
                          Desktop
                        </button>
                        <button
                          type="button"
                          onClick={() => setSitePreviewDevice('mobile')}
                          className={`rounded-md px-2 py-0.5 ${
                            sitePreviewDevice === 'mobile' ? 'bg-white text-black font-semibold' : 'text-white/60 hover:text-white'
                          }`}
                        >
                          Celular
                        </button>
                      </div>
                    </div>

                    {/* 1-Click Agency Template Switcher */}
                    <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-black/25 px-3.5 py-2">
                      <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                        Template:
                      </span>
                      {WEBSITE_THEMES.map((themeKey) => {
                        const active = data.website?.theme === themeKey;
                        return (
                          <button
                            key={themeKey}
                            type="button"
                            disabled={siteEditBusy || busyLabel !== null}
                            onClick={() => void handleSwitchSiteTheme(themeKey)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                              active
                                ? 'bg-white text-black font-semibold'
                                : 'border border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {WEBSITE_THEME_LABELS[themeKey]}
                          </button>
                        );
                      })}
                    </div>

                    {/* Live sandboxed iframe preview of the brand's actual website */}
                    <div className="relative flex justify-center bg-[#09090b] p-3">
                      {siteEditBusy && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 backdrop-blur-xs">
                          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/80 px-4 py-2 text-xs font-medium text-white">
                            <Loader2 size={13} className="animate-spin" /> Aplicando alteração no site…
                          </span>
                        </div>
                      )}
                      <iframe
                        title={`Preview do site ${data.brandDna?.name ?? approved.name}`}
                        srcDoc={exportWebsiteHtml(data.website, data.visualIdentity, data.mockups)}
                        sandbox="allow-same-origin"
                        className={`h-[400px] rounded-xl border border-white/10 bg-white transition-all ${
                          sitePreviewDevice === 'mobile' ? 'w-[340px]' : 'w-full'
                        }`}
                      />
                    </div>

                    {/* Live "Mudar site no chat" bar */}
                    <div className="border-t border-white/10 bg-black/30 px-3.5 py-3">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSiteChatEdit(siteChatInput);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={siteChatInput}
                          onChange={(e) => setSiteChatInput(e.target.value)}
                          disabled={siteEditBusy || busyLabel !== null}
                          placeholder='Peça qualquer mudança no site: "deixa luxo escuro", "coloca WhatsApp 11999998888", "muda o título para..."'
                          className="flex-1 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={siteEditBusy || busyLabel !== null || siteChatInput.trim().length < 2}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-white/90 disabled:opacity-40"
                        >
                          {siteEditBusy ? <Loader2 size={12} className="animate-spin" /> : <ArrowUp size={12} />}
                          Mudar
                        </button>
                      </form>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[
                          'Deixar mais luxuoso',
                          'Cor principal dourado',
                          'Reescrever textos mais persuasivos',
                          'Mudar CTA para Agendar agora',
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={siteEditBusy || busyLabel !== null}
                            onClick={() => void handleSiteChatEdit(chip)}
                            className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-[10px] text-white/65 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Action bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-white/[0.02] p-3.5">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyLabel !== null}
                          onClick={() => void handlePublish()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-white/90 disabled:opacity-50"
                        >
                          {data.website.published ? <Check size={13} /> : <Rocket size={13} />}
                          {data.website.published ? 'Publicado' : 'Publicar em 1 clique'}
                        </button>
                        {data.website.published && (
                          <a
                            href={`/site/${data.website.subdomain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                          >
                            Abrir site ao vivo <ExternalLink size={12} />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            downloadBrandKitZip({
                              brandName: data.brandDna?.name || approved?.name || 'marca',
                              brandDna: data.brandDna,
                              visualIdentity: data.visualIdentity,
                              mockups: data.mockups,
                              website: data.website,
                            });
                            setNotice('Kit Completo (.zip) baixado com logos SVG, mockups, manual e site HTML5!');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
                        >
                          <Download size={12} /> Baixar Kit Completo (.zip)
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            downloadFile(
                              exportWebsiteHtml(data.website!, data.visualIdentity, data.mockups),
                              `${data.website!.subdomain}.html`,
                              'text/html;charset=utf-8',
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-white/80 hover:bg-white/10"
                        >
                          <Download size={11} /> HTML
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdvancedMode(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-white/80 hover:bg-white/10"
                        >
                          Editar site / INPI <ExternalLink size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Compact steps & legal notice */}
                <p className="text-[11px] text-white/45">
                  Etapas concluídas:{' '}
                  {data.run.steps
                    .filter((s) => s.status === 'completed')
                    .map((s) => STEP_LABELS[s.key])
                    .join(' · ')}
                  . {TRADEMARK_DISCLAIMER}
                </p>
              </div>
            )}
            <div ref={endRef} />
          </>
        )}
      </div>

      {/* Pinned Manus-style single chat composer (hidden when embedded in main CLauthor chat) */}
      {!embedded && (
        <form
          onSubmit={(e) => void handleComposerSubmit(e)}
          className="mt-3 flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] p-2 focus-within:border-[#E5484D]/60"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busyLabel !== null}
            placeholder={
              !data
                ? 'Descreva a marca que você quer criar… (ex.: marca fitness feminina premium)'
                : 'Peça ajustes nos nomes (ex.: mais curtos, mais luxuosos, em português)…'
            }
            className="flex-1 bg-transparent px-2.5 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busyLabel !== null || input.trim().length < 3}
            aria-label="Enviar"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E5484D] text-white transition hover:bg-[#d13b40] disabled:opacity-40"
          >
            {busyLabel ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={16} />}
          </button>
        </form>
      )}
    </div>
  );
}
