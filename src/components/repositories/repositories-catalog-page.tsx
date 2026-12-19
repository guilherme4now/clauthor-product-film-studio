import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardPlus,
  ExternalLink,
  GitBranch,
  Info,
  Loader2,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import type {
  CompanySize,
  DeploymentType,
  ExplainableRankingResult,
  RecommendationType,
  RepositoryEvaluationRecord,
  RepositoryRecord,
  RepositorySourceRecord,
  RiskLevel,
} from '@/lib/repositories/catalog-types';

type CatalogItem = RepositoryRecord & { ranking: ExplainableRankingResult };

interface DetailPayload {
  repository: RepositoryRecord;
  ranking: ExplainableRankingResult;
  sources: RepositorySourceRecord[];
  evaluations: RepositoryEvaluationRecord[];
}

const SIZE_LABEL: Record<CompanySize, string> = {
  small: 'Pequena empresa',
  medium: 'Média empresa',
  large: 'Grande empresa',
  all: 'Pequena a grande empresa',
};

const DEPLOY_LABEL: Record<DeploymentType, string> = {
  cloud: 'Cloud',
  self_hosted: 'Self-hosted',
  both: 'Cloud + Self-hosted',
  reference: 'Referência',
};

const RISK_LABEL: Record<RiskLevel, string> = {
  low: 'Risco baixo',
  medium: 'Risco moderado',
  high: 'Risco elevado',
};

const REC_LABEL: Record<RecommendationType, string> = {
  optional_deployment: 'Implantação opcional',
  strong_reference: 'Referência forte',
  reference_only: 'Somente referência',
};

function formatDatePt(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function RepositoriesCatalogPage() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [companySize, setCompanySize] = useState<CompanySize | 'any'>('any');
  const [deploymentType, setDeploymentType] = useState<DeploymentType | 'any'>('any');
  const [riskLevel, setRiskLevel] = useState<RiskLevel | 'any'>('any');
  const [recommendationType, setRecommendationType] = useState<RecommendationType | 'any'>('any');

  // Detail modal
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Briefing modal
  const [briefingRepo, setBriefingRepo] = useState<CatalogItem | null>(null);
  const [briefingJustification, setBriefingJustification] = useState('');
  const [briefingSubmitting, setBriefingSubmitting] = useState(false);
  const [briefingFeedback, setBriefingFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Deployment review modal
  const [reviewRepo, setReviewRepo] = useState<CatalogItem | null>(null);
  const [reviewCompanySize, setReviewCompanySize] = useState<CompanySize>('small');
  const [reviewBusinessCase, setReviewBusinessCase] = useState('');
  const [reviewSensitivity, setReviewSensitivity] = useState<'low' | 'medium' | 'high'>('medium');
  const [reviewPreference, setReviewPreference] = useState<DeploymentType>('cloud');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (category !== 'all') params.set('category', category);
      if (companySize !== 'any') params.set('company_size', companySize);
      if (deploymentType !== 'any') params.set('deployment_type', deploymentType);
      if (riskLevel !== 'any') params.set('risk_level', riskLevel);
      if (recommendationType !== 'any') params.set('recommendation_type', recommendationType);

      const res = await fetch(`/api/catalog/repositories?${params.toString()}`);
      const json = (await res.json()) as {
        ok: boolean;
        items?: CatalogItem[];
        categories?: string[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || 'Não foi possível carregar o catálogo.');
        return;
      }
      setItems(json.items ?? []);
      if (json.categories && json.categories.length > 0 && categories.length === 0) {
        setCategories(json.categories);
      }
    } catch {
      setError('Erro de conexão ao consultar o catálogo de repositórios.');
    } finally {
      setLoading(false);
    }
  }, [q, category, companySize, deploymentType, riskLevel, recommendationType, categories.length]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCatalog();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  const openDetails = async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/catalog/repositories/${encodeURIComponent(id)}`);
      const json = (await res.json()) as { ok: boolean } & Partial<DetailPayload>;
      if (res.ok && json.ok && json.repository && json.ranking) {
        setDetail({
          repository: json.repository,
          ranking: json.ranking,
          sources: json.sources ?? [],
          evaluations: json.evaluations ?? [],
        });
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const getAccessToken = async (): Promise<string | null> => {
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    } catch {
      return null;
    }
  };

  const handleAddToBriefing = async () => {
    if (!briefingRepo) return;
    setBriefingSubmitting(true);
    setBriefingFeedback(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        setBriefingFeedback({
          ok: false,
          text: 'Faça login na sua conta Clauthor para registrar este repositório no seu briefing.',
        });
        return;
      }
      const res = await fetch(
        `/api/catalog/repositories/${encodeURIComponent(briefingRepo.id)}/add-to-briefing`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ justification: briefingJustification }),
        },
      );
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setBriefingFeedback({ ok: false, text: json.error || 'Não foi possível salvar no briefing.' });
        return;
      }
      setBriefingFeedback({
        ok: true,
        text: `${briefingRepo.name} registrado no seu briefing com justificativa e data.`,
      });
      setBriefingJustification('');
    } catch {
      setBriefingFeedback({ ok: false, text: 'Erro de rede ao adicionar ao briefing.' });
    } finally {
      setBriefingSubmitting(false);
    }
  };

  const handleRequestReview = async () => {
    if (!reviewRepo) return;
    setReviewSubmitting(true);
    setReviewFeedback(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        setReviewFeedback({
          ok: false,
          text: 'Faça login na sua conta Clauthor para solicitar uma avaliação humana de implantação.',
        });
        return;
      }
      const res = await fetch(
        `/api/catalog/repositories/${encodeURIComponent(reviewRepo.id)}/request-deployment-review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            company_size: reviewCompanySize,
            business_case: reviewBusinessCase,
            data_sensitivity: reviewSensitivity,
            deployment_preference: reviewPreference,
          }),
        },
      );
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setReviewFeedback({ ok: false, text: json.error || 'Não foi possível criar a tarefa.' });
        return;
      }
      setReviewFeedback({
        ok: true,
        text: `Tarefa de avaliação humana criada para ${reviewRepo.name}. Nenhuma instalação automática foi executada.`,
      });
      setReviewBusinessCase('');
    } catch {
      setReviewFeedback({ ok: false, text: 'Erro de rede ao enviar solicitação.' });
    } finally {
      setReviewSubmitting(false);
    }
  };

  const activeFiltersCount = useMemo(
    () =>
      [
        category !== 'all',
        companySize !== 'any',
        deploymentType !== 'any',
        riskLevel !== 'any',
        recommendationType !== 'any',
        Boolean(q.trim()),
      ].filter(Boolean).length,
    [category, companySize, deploymentType, riskLevel, recommendationType, q],
  );

  return (
    <div className="public-site is-clay min-h-screen bg-[#07070A] text-[#F5F5F7]">
      <Navbar />

      <main className="mx-auto max-w-7xl px-5 pb-24 pt-28 sm:px-8 sm:pt-32">
        {/* Header */}
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11.5px] font-medium text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
            Catálogo Curado · Avaliação Humana Obrigatória
          </span>
          <h1 className="mt-4 font-[family-name:var(--font-sora)] text-[2rem] font-semibold leading-[1.1] tracking-[-0.035em] text-white sm:text-[2.75rem]">
            Repositórios recomendados<span className="text-[#E5484D]">.</span>
          </h1>
          <p className="mt-3 max-w-[60ch] text-[15px] leading-[1.65] text-zinc-400">
            Catálogo técnico de projetos open-source oficiais para pequenas e grandes empresas. O Clauthor atua como
            curadoria, recomendação explicável e ponto de avaliação —{' '}
            <strong className="font-medium text-white">
              nenhum repositório é clonado, instalado ou executado automaticamente
            </strong>
            .
          </p>
        </div>

        {/* Governance Notice Banner */}
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#0E0E13] px-5 py-3.5 text-xs text-zinc-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Ranking explicável baseado em 10 critérios técnicos, operacionais e de licença (nunca apenas estrelas).
            Qualquer implantação exige revisão e aprovação humana explícita.
          </span>
        </div>

        {/* Search & Filters */}
        <section
          aria-label="Busca e filtros de repositórios"
          className="mt-8 rounded-2xl border border-white/10 bg-[#0E0E13] p-4 shadow-[0_12px_36px_-24px_rgba(0,0,0,0.75)] sm:p-5"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar por nome ou descrição..."
                className="w-full rounded-xl border border-white/12 bg-[#07070A] py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filtrar por categoria"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#07070A] px-3 py-2.5 text-xs font-medium text-white focus:border-white/40 focus:outline-none md:col-span-2"
            >
              <option value="all">Todas as categorias</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por porte da empresa"
              value={companySize}
              onChange={(e) => setCompanySize(e.target.value as CompanySize | 'any')}
              className="rounded-xl border border-white/12 bg-[#07070A] px-3 py-2.5 text-xs font-medium text-white focus:border-white/40 focus:outline-none md:col-span-2"
            >
              <option value="any">Porte: Todos</option>
              <option value="small">Pequena empresa</option>
              <option value="medium">Média empresa</option>
              <option value="large">Grande empresa</option>
              <option value="all">Pequena a grande</option>
            </select>

            <select
              aria-label="Filtrar por tipo de implantação"
              value={deploymentType}
              onChange={(e) => setDeploymentType(e.target.value as DeploymentType | 'any')}
              className="rounded-xl border border-white/12 bg-[#07070A] px-3 py-2.5 text-xs font-medium text-white focus:border-white/40 focus:outline-none md:col-span-2"
            >
              <option value="any">Implantação: Todas</option>
              <option value="cloud">Cloud</option>
              <option value="self_hosted">Self-hosted</option>
              <option value="both">Cloud + Self-hosted</option>
              <option value="reference">Referência</option>
            </select>

            <select
              aria-label="Filtrar por nível de risco"
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value as RiskLevel | 'any')}
              className="rounded-xl border border-white/12 bg-[#07070A] px-3 py-2.5 text-xs font-medium text-white focus:border-white/40 focus:outline-none md:col-span-1"
            >
              <option value="any">Risco</option>
              <option value="low">Baixo</option>
              <option value="medium">Médio</option>
              <option value="high">Alto</option>
            </select>

            <select
              aria-label="Filtrar por tipo de recomendação"
              value={recommendationType}
              onChange={(e) => setRecommendationType(e.target.value as RecommendationType | 'any')}
              className="rounded-xl border border-white/12 bg-[#07070A] px-3 py-2.5 text-xs font-medium text-white focus:border-white/40 focus:outline-none md:col-span-1"
            >
              <option value="any">Tipo</option>
              <option value="optional_deployment">Implantação opcional</option>
              <option value="strong_reference">Referência forte</option>
              <option value="reference_only">Somente referência</option>
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {loading ? 'Atualizando...' : `${items.length} repositórios exibidos`}
            </span>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setCategory('all');
                  setCompanySize('any');
                  setDeploymentType('any');
                  setRiskLevel('any');
                  setRecommendationType('any');
                }}
                className="font-medium text-white underline underline-offset-4 hover:text-[#E5484D]"
              >
                Limpar filtros ({activeFiltersCount})
              </button>
            )}
          </div>
        </section>

        {error && (
          <div className="mt-6 rounded-2xl border border-red-500/35 bg-red-500/10 px-5 py-4 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Cards Grid */}
        <section className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((repo) => (
            <article
              key={repo.id}
              className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0E0E13] p-5 transition-all hover:border-white/25 hover:shadow-[0_16px_40px_-28px_rgba(0,0,0,0.85)]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold tracking-[-0.02em] text-white">
                      {repo.name}
                    </h2>
                    <p className="mt-0.5 text-[11.5px] font-medium text-zinc-400">{repo.category}</p>
                  </div>
                  <span
                    title="Pontuação explicável baseada em 10 critérios técnicos e operacionais"
                    className="shrink-0 rounded-full bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#07070A]"
                  >
                    {repo.ranking.totalScore}/100
                  </span>
                </div>

                <p className="mt-3 text-[13.5px] leading-relaxed text-zinc-300">{repo.description}</p>

                <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-medium">
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-zinc-300">
                    {SIZE_LABEL[repo.company_size]}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-zinc-300">
                    {DEPLOY_LABEL[repo.deployment_type]}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-zinc-300">
                    {REC_LABEL[repo.recommendation_type]}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 ${
                      repo.risk_level === 'low'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : repo.risk_level === 'medium'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-red-500/15 text-red-300'
                    }`}
                  >
                    {RISK_LABEL[repo.risk_level]}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-[11.5px] text-zinc-400">
                  <div>
                    <dt className="text-zinc-500">Licença</dt>
                    <dd className="font-medium text-white">{repo.license}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Última versão</dt>
                    <dd className="font-mono font-medium text-white">{repo.latest_release}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Última atualização</dt>
                    <dd className="font-medium text-white">{formatDatePt(repo.last_commit_at)}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Links oficiais</dt>
                    <dd className="flex items-center gap-2.5">
                      <a
                        href={repo.github_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-white underline underline-offset-2 hover:text-[#E5484D]"
                      >
                        GitHub <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={repo.official_docs_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-white underline underline-offset-2 hover:text-[#E5484D]"
                      >
                        Docs <BookOpen className="h-3 w-3" />
                      </a>
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 flex flex-col gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => void openDetails(repo.id)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white transition-colors hover:border-white/35"
                >
                  <Info className="h-3.5 w-3.5" /> Ver detalhes
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBriefingRepo(repo);
                      setBriefingFeedback(null);
                      setBriefingJustification('');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-2 text-[11.5px] font-medium text-white transition-colors hover:bg-white/[0.12]"
                  >
                    <ClipboardPlus className="h-3.5 w-3.5" /> Adicionar ao briefing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewRepo(repo);
                      setReviewFeedback(null);
                      setReviewBusinessCase('');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-3 py-2 text-[11.5px] font-medium text-[#07070A] transition-colors hover:bg-zinc-200"
                  >
                    <GitBranch className="h-3.5 w-3.5" /> Solicitar avaliação
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>

        {/* Detail Modal */}
        {(detail || detailLoading) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/12 bg-[#0E0E13] p-6 shadow-2xl sm:p-8">
              {detailLoading || !detail ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-400">
                        {detail.repository.category}
                      </span>
                      <h2 className="mt-1 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white">
                        {detail.repository.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetail(null)}
                      aria-label="Fechar detalhes"
                      className="rounded-full border border-white/12 p-2 text-zinc-400 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Human Review Warning */}
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      <strong>Aviso de governança:</strong> qualquer implantação, integração ou execução deste
                      repositório depende obrigatoriamente de avaliação e aprovação humana. O Clauthor não clona nem
                      instala repositórios automaticamente.
                    </span>
                  </div>

                  <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-[#07070A] p-4">
                      <strong className="text-xs uppercase tracking-wider text-zinc-400">Para que serve</strong>
                      <p className="mt-1.5 text-zinc-200">{detail.repository.description}</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#07070A] p-4">
                      <strong className="text-xs uppercase tracking-wider text-zinc-400">
                        Para qual empresa é indicado
                      </strong>
                      <p className="mt-1.5 text-zinc-200">
                        {SIZE_LABEL[detail.repository.company_size]} — {detail.repository.recommended_for}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    <div className="rounded-xl border border-white/10 p-3">
                      <span className="text-zinc-500">Recomendação</span>
                      <strong className="mt-1 block text-white">
                        {REC_LABEL[detail.repository.recommendation_type]}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-white/10 p-3">
                      <span className="text-zinc-500">Implantação</span>
                      <strong className="mt-1 block text-white">
                        {DEPLOY_LABEL[detail.repository.deployment_type]}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-white/10 p-3">
                      <span className="text-zinc-500">Licença</span>
                      <strong className="mt-1 block text-white">{detail.repository.license}</strong>
                    </div>
                    <div className="rounded-xl border border-white/10 p-3">
                      <span className="text-zinc-500">Última sincronização</span>
                      <strong className="mt-1 block text-white">
                        {formatDatePt(detail.repository.last_synced_at)}
                      </strong>
                    </div>
                  </div>

                  {/* Technical requirements, integrations, risks */}
                  <div className="mt-5 grid gap-4 sm:grid-cols-3">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Requisitos técnicos
                      </h3>
                      <ul className="mt-2 space-y-1.5 text-xs text-zinc-300">
                        {(detail.repository.technical_requirements ?? []).map((req) => (
                          <li key={req}>• {req}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Integrações
                      </h3>
                      <ul className="mt-2 space-y-1.5 text-xs text-zinc-300">
                        {(detail.repository.integrations ?? []).map((intg) => (
                          <li key={intg}>• {intg}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Riscos</h3>
                      <ul className="mt-2 space-y-1.5 text-xs text-zinc-300">
                        {(detail.evaluations[0]?.risks ?? [RISK_LABEL[detail.repository.risk_level]]).map((risk) => (
                          <li key={risk}>• {risk}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Explainable Ranking Breakdown */}
                  <div className="mt-6 rounded-2xl border border-white/10 bg-[#07070A] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                        Ranking explicável · {detail.ranking.totalScore}/100 ({detail.ranking.tier})
                      </h3>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {detail.ranking.factors.map((f) => (
                        <div key={f.key} className="rounded-xl border border-white/10 bg-[#0E0E13] p-2.5 text-xs">
                          <div className="flex items-center justify-between font-medium text-white">
                            <span>{f.label}</span>
                            <span className="font-mono">
                              {f.points}/{f.maxPoints}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-zinc-400">{f.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Official Sources */}
                  <div className="mt-5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Fontes oficiais verificadas
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {detail.sources.map((src) => (
                        <li key={src.id} className="flex items-center justify-between gap-2">
                          <a
                            href={src.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-white underline underline-offset-2 hover:text-[#E5484D]"
                          >
                            {src.source_title} <ExternalLink className="h-3 w-3" />
                          </a>
                          <span className="text-[11px] text-zinc-500">{formatDatePt(src.checked_at)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Add to Briefing Modal */}
        {briefingRepo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl border border-white/12 bg-[#0E0E13] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                  Adicionar {briefingRepo.name} ao briefing
                </h2>
                <button
                  type="button"
                  onClick={() => setBriefingRepo(null)}
                  className="rounded-full border border-white/12 p-1.5 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs text-zinc-400">
                O repositório será registrado no seu briefing com nome, categoria, URL oficial, justificativa e data.
              </p>
              <textarea
                rows={4}
                value={briefingJustification}
                onChange={(e) => setBriefingJustification(e.target.value)}
                placeholder="Explique por que este repositório faz sentido para o seu projeto ou empresa..."
                className="mt-4 w-full rounded-xl border border-white/12 bg-[#07070A] p-3 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
              />
              {briefingFeedback && (
                <div
                  className={`mt-3 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
                    briefingFeedback.ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                  }`}
                >
                  {briefingFeedback.ok && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  <span>{briefingFeedback.text}</span>
                </div>
              )}
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBriefingRepo(null)}
                  className="rounded-full border border-white/12 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={briefingSubmitting}
                  onClick={() => void handleAddToBriefing()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-medium text-[#07070A] hover:bg-zinc-200 disabled:opacity-60"
                >
                  {briefingSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Registrar no briefing
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Request Deployment Review Modal */}
        {reviewRepo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl border border-white/12 bg-[#0E0E13] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                  Solicitar avaliação · {reviewRepo.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setReviewRepo(null)}
                  className="rounded-full border border-white/12 p-1.5 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs text-zinc-400">
                Esta ação cria uma tarefa de avaliação técnica e jurídica humana. Nada é instalado ou executado
                automaticamente.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="text-xs font-medium text-zinc-300">
                  Porte
                  <select
                    value={reviewCompanySize}
                    onChange={(e) => setReviewCompanySize(e.target.value as CompanySize)}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070A] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="small">Pequena</option>
                    <option value="medium">Média</option>
                    <option value="large">Grande</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-zinc-300">
                  Sensibilidade dos dados
                  <select
                    value={reviewSensitivity}
                    onChange={(e) => setReviewSensitivity(e.target.value as 'low' | 'medium' | 'high')}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070A] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta (LGPD/Financeiro)</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-zinc-300">
                  Preferência
                  <select
                    value={reviewPreference}
                    onChange={(e) => setReviewPreference(e.target.value as DeploymentType)}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#07070A] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="cloud">Cloud</option>
                    <option value="self_hosted">Self-hosted</option>
                    <option value="both">Avaliar ambos</option>
                  </select>
                </label>
              </div>

              <textarea
                rows={4}
                value={reviewBusinessCase}
                onChange={(e) => setReviewBusinessCase(e.target.value)}
                placeholder="Descreva o caso de negócio, equipe envolvida e integrações desejadas..."
                className="mt-3 w-full rounded-xl border border-white/12 bg-[#07070A] p-3 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
              />

              {reviewFeedback && (
                <div
                  className={`mt-3 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
                    reviewFeedback.ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                  }`}
                >
                  {reviewFeedback.ok && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  <span>{reviewFeedback.text}</span>
                </div>
              )}

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewRepo(null)}
                  className="rounded-full border border-white/12 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={reviewSubmitting}
                  onClick={() => void handleRequestReview()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-medium text-[#07070A] hover:bg-zinc-200 disabled:opacity-60"
                >
                  {reviewSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Criar tarefa de avaliação
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
