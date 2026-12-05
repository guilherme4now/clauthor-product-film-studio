import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Play,
  Search,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { TeamTemplate } from "@/lib/product-squads-data";
import { cn } from "@/lib/utils";

export type TeamDirectoryCategory = "all" | "active" | "creative" | "marketing" | "legal";

const CATEGORY_TABS: Array<{ id: TeamDirectoryCategory; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "active", label: "Meus ativos" },
  { id: "creative", label: "Criação & Vídeo" },
  { id: "marketing", label: "Vendas & Ads" },
  { id: "legal", label: "Jurídico & Gestão" },
];

const CATEGORY_LABEL: Record<Exclude<TeamDirectoryCategory, "all" | "active">, string> = {
  creative: "Criação & Vídeo",
  marketing: "Vendas & Ads",
  legal: "Jurídico & Gestão",
};

interface TeamsDirectoryViewProps {
  teams: TeamTemplate[];
  subscribedTeamIds: Set<string>;
  hasFullAccess: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  category: TeamDirectoryCategory;
  onCategoryChange: (cat: TeamDirectoryCategory) => void;
  getTeamCategory: (teamId: string) => Exclude<TeamDirectoryCategory, "all" | "active">;
  onOpenTeam: (team: TeamTemplate) => void;
  onHireTeam: (team: TeamTemplate) => void;
  checkoutFeedback?: { type: "success" | "error"; text: string } | null;
}

export function TeamsDirectoryView({
  teams,
  subscribedTeamIds,
  hasFullAccess,
  search,
  onSearchChange,
  category,
  onCategoryChange,
  getTeamCategory,
  onOpenTeam,
  onHireTeam,
  checkoutFeedback,
}: TeamsDirectoryViewProps) {
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [inspectTeam, setInspectTeam] = useState<TeamTemplate | null>(null);

  useEffect(() => {
    if (!inspectTeam) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInspectTeam(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspectTeam]);

  const isTeamSoon = (team: TeamTemplate) => Boolean(team.comingSoon) && !hasFullAccess;
  const isTeamActive = (team: TeamTemplate) =>
    !isTeamSoon(team) && (subscribedTeamIds.has(team.id) || Boolean(team.usesReelsStudio));

  const trimmedSearch = search.trim().toLowerCase();

  const matchesQuery = (team: TeamTemplate) => {
    if (!trimmedSearch) return true;
    return (
      team.name.toLowerCase().includes(trimmedSearch) ||
      team.description.toLowerCase().includes(trimmedSearch) ||
      team.agents.some(
        (a) =>
          a.name.toLowerCase().includes(trimmedSearch) ||
          a.role.toLowerCase().includes(trimmedSearch),
      )
    );
  };

  const telemetry = useMemo(() => {
    let activeTeams = 0;
    let activeAgents = 0;
    for (const team of teams) {
      if (isTeamActive(team)) {
        activeTeams += 1;
        activeAgents += team.agents.length;
      }
    }
    return { activeTeams, activeAgents };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams, subscribedTeamIds, hasFullAccess]);

  const categoryCounts = useMemo(() => {
    const counts: Record<TeamDirectoryCategory, number> = {
      all: 0,
      active: 0,
      creative: 0,
      marketing: 0,
      legal: 0,
    };
    for (const team of teams) {
      if (!matchesQuery(team)) continue;
      const soon = isTeamSoon(team);
      const active = isTeamActive(team);
      const cat = getTeamCategory(team.id);
      if (!soon) {
        counts.all += 1;
        counts[cat] += 1;
      }
      if (active) {
        counts.active += 1;
      }
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams, subscribedTeamIds, hasFullAccess, trimmedSearch]);

  const { activeList, availableList, comingSoonList } = useMemo(() => {
    const active: TeamTemplate[] = [];
    const available: TeamTemplate[] = [];
    const soon: TeamTemplate[] = [];

    for (const team of teams) {
      if (!matchesQuery(team)) continue;
      const teamSoon = isTeamSoon(team);
      const teamActive = isTeamActive(team);
      const teamCat = getTeamCategory(team.id);

      if (category === "active" && !teamActive) continue;
      if (category !== "all" && category !== "active" && teamCat !== category) continue;

      if (teamSoon) soon.push(team);
      else if (teamActive) active.push(team);
      else available.push(team);
    }

    return { activeList: active, availableList: available, comingSoonList: soon };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams, subscribedTeamIds, hasFullAccess, trimmedSearch, category]);

  const totalVisible = activeList.length + availableList.length + comingSoonList.length;
  const shouldShowSoon = showComingSoon || Boolean(trimmedSearch);

  const renderCard = (team: TeamTemplate, status: "active" | "available" | "soon") => {
    const Icon = team.icon;
    const catLabel = CATEGORY_LABEL[getTeamCategory(team.id)];
    const previewAgents = team.agents.slice(0, 3);
    const remainingAgents = Math.max(0, team.agents.length - previewAgents.length);

    return (
      <article
        key={team.id}
        style={{ "--tm-accent": team.accent || "#e5484d" } as CSSProperties}
        className={cn(
          "tm-card",
          status === "active" && "is-active",
          status === "soon" && "is-soon",
        )}
      >
        <span className="tm-card-glow" aria-hidden="true" />

        <div className="tm-card-top">
          <div className="tm-card-icon-wrap">
            <span className="tm-card-icon" aria-hidden="true">
              <Icon size={18} strokeWidth={1.75} />
            </span>
            <span className="tm-card-cat">{catLabel}</span>
          </div>

          {status === "active" ? (
            <span className="tm-status-badge is-active">
              <i aria-hidden="true" />
              {team.usesReelsStudio && !subscribedTeamIds.has(team.id) ? "Teste liberado" : "Ativo"}
            </span>
          ) : status === "soon" ? (
            <span className="tm-status-badge is-soon">
              <Clock size={11} aria-hidden="true" />
              Em breve
            </span>
          ) : (
            <span className="tm-price-pill">{team.price ? `R$ ${team.price}/mês` : "Incluso"}</span>
          )}
        </div>

        <div className="tm-card-body">
          <h3 className="tm-card-title">{team.name}</h3>
          <p className="tm-card-desc">{team.description}</p>
        </div>

        {/* Inline AI Specialists Preview */}
        <button
          type="button"
          className="tm-agents-strip"
          onClick={() => setInspectTeam(team)}
          title={`Ver os ${team.agents.length} especialistas de ${team.name}`}
        >
          <div className="tm-agents-chips">
            {previewAgents.map((agent) => (
              <span key={agent.name} className="tm-agent-chip">
                {agent.name}
              </span>
            ))}
            {remainingAgents > 0 && (
              <span className="tm-agent-chip is-more">+{remainingAgents}</span>
            )}
          </div>
          <span className="tm-agents-count">
            <Users size={11} aria-hidden="true" />
            {team.agents.length}
          </span>
        </button>

        <div className="tm-card-footer">
          <button type="button" className="tm-inspect-link" onClick={() => setInspectTeam(team)}>
            Ver especialistas
          </button>

          {status === "active" ? (
            <button type="button" className="tm-cta is-primary" onClick={() => onOpenTeam(team)}>
              Abrir time <ArrowRight size={13} strokeWidth={2.1} />
            </button>
          ) : status === "available" ? (
            <button type="button" className="tm-cta is-outline" onClick={() => onHireTeam(team)}>
              Ativar <ArrowRight size={13} strokeWidth={1.9} />
            </button>
          ) : null}
        </div>
      </article>
    );
  };

  const inspectStatus: "active" | "available" | "soon" | null = inspectTeam
    ? isTeamSoon(inspectTeam)
      ? "soon"
      : isTeamActive(inspectTeam)
        ? "active"
        : "available"
    : null;

  return (
    <div className="tm-page">
      {checkoutFeedback && (
        <div
          className={checkoutFeedback.type === "success" ? "auth-success" : "ms-chat-error"}
          role="status"
        >
          {checkoutFeedback.text}
        </div>
      )}

      {/* Modern Hero Banner + Interactive Featured Squad Spotlight */}
      <motion.div
        className="tm-hero"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="tm-hero-copy">
          <span className="tm-hero-eyebrow">
            <Sparkles size={12} aria-hidden="true" />
            SQUADS ESPECIALISTAS DE IA
          </span>
          <h2>Escolha um time pronto e opere em escala</h2>
          <p>
            Cada time reúne múltiplos agentes treinados para trabalhar em conjunto — do briefing à
            entrega final direto no seu chat.
          </p>
        </div>

        <div className="tm-hero-metrics">
          <div className="tm-metric-pill">
            <Zap size={13} aria-hidden="true" />
            <div>
              <strong>{telemetry.activeTeams}</strong>
              <span>Times ativos</span>
            </div>
          </div>
          <div className="tm-metric-pill">
            <Users size={13} aria-hidden="true" />
            <div>
              <strong>{telemetry.activeAgents}</strong>
              <span>Agentes prontos</span>
            </div>
          </div>
        </div>
      </motion.div>

      {!trimmedSearch &&
        category === "all" &&
        activeList[0] &&
        (() => {
          const spotlight = activeList[0];
          const SpotIcon = spotlight.icon;
          return (
            <motion.section
              className="tm-spotlight"
              style={{ "--tm-accent": spotlight.accent || "#e5484d" } as CSSProperties}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              aria-label={`Destaque: ${spotlight.name}`}
            >
              <div className="tm-spotlight-left">
                <div className="tm-spotlight-badge-row">
                  <span className="tm-card-icon" aria-hidden="true">
                    <SpotIcon size={18} strokeWidth={1.8} />
                  </span>
                  <span className="tm-status-badge is-active">
                    <i aria-hidden="true" />
                    Em destaque · Pronto para disparar
                  </span>
                </div>
                <h3>{spotlight.name}</h3>
                <p>{spotlight.description}</p>
                <div className="tm-spotlight-actions">
                  <button
                    type="button"
                    className="tm-cta is-primary"
                    onClick={() => onOpenTeam(spotlight)}
                  >
                    <Play size={12} fill="currentColor" aria-hidden="true" />
                    Disparar agora no chat
                  </button>
                  <button
                    type="button"
                    className="tm-cta is-outline"
                    onClick={() => setInspectTeam(spotlight)}
                  >
                    Ver {spotlight.agents.length} agentes
                  </button>
                </div>
              </div>

              <div className="tm-spotlight-pipeline" aria-label="Pipeline de agentes do time">
                <span className="tm-pipeline-label">FLUXO MULTI-AGENTE AO VIVO</span>
                <div className="tm-pipeline-track">
                  {spotlight.agents.slice(0, 4).map((agent, idx) => (
                    <div key={agent.name} className="tm-pipeline-step">
                      <span className="tm-pipeline-num">{String(idx + 1).padStart(2, "0")}</span>
                      <div>
                        <strong>{agent.name}</strong>
                        <span>{agent.role}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.section>
          );
        })()}

      {/* Floating Glass Toolbar */}
      <div className="tm-toolbar">
        <div className="hm-search">
          <Search size={15} strokeWidth={1.75} className="hm-search-icon" aria-hidden="true" />
          <input
            type="text"
            aria-label="Buscar times ou especialidades"
            placeholder="Buscar time, objetivo ou especialista…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="hm-search-clear"
              aria-label="Limpar busca"
              onClick={() => onSearchChange("")}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="tm-tabs" role="tablist" aria-label="Filtrar times por categoria">
          {CATEGORY_TABS.map((tab) => {
            const count = categoryCounts[tab.id];
            const isSelected = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={cn("tm-tab", isSelected && "is-active")}
                onClick={() => onCategoryChange(tab.id)}
              >
                <span>{tab.label}</span>
                <em>{count}</em>
              </button>
            );
          })}
        </div>
      </div>

      {totalVisible === 0 ? (
        <div className="hm-empty">
          <h3>Nenhum time encontrado</h3>
          <p>
            {trimmedSearch
              ? `Não encontramos resultados para “${search.trim()}”.`
              : "Nenhum time disponível nesta categoria."}
          </p>
          <button
            type="button"
            className="hm-action-pill"
            onClick={() => {
              onSearchChange("");
              onCategoryChange("all");
            }}
          >
            Ver todos os times
          </button>
        </div>
      ) : (
        <div className="tm-sections">
          {activeList.length > 0 && (
            <section className="tm-section" aria-label="Times ativos">
              <div className="tm-section-head">
                <h3>Prontos para usar agora</h3>
                <span>{activeList.length}</span>
              </div>
              <div className="tm-grid">{activeList.map((team) => renderCard(team, "active"))}</div>
            </section>
          )}

          {availableList.length > 0 && (
            <section className="tm-section" aria-label="Times disponíveis">
              <div className="tm-section-head">
                <h3>Disponíveis para ativar</h3>
                <span>{availableList.length}</span>
              </div>
              <div className="tm-grid">
                {availableList.map((team) => renderCard(team, "available"))}
              </div>
            </section>
          )}

          {comingSoonList.length > 0 && (
            <section className="tm-section" aria-label="Próximos lançamentos">
              <button
                type="button"
                className="tm-soon-toggle"
                aria-expanded={shouldShowSoon}
                onClick={() => setShowComingSoon((v) => !v)}
              >
                <span>Próximos lançamentos ({comingSoonList.length})</span>
                <ChevronDown size={15} className={cn("hm-chevron", shouldShowSoon && "is-open")} />
              </button>

              {shouldShowSoon && (
                <div className="tm-grid">
                  {comingSoonList.map((team) => renderCard(team, "soon"))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Sleek Glassmorphic Squad Inspector Modal */}
      {inspectTeam && inspectStatus && (
        <div
          className="ms-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Especialistas de ${inspectTeam.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectTeam(null);
          }}
        >
          <div
            className="tm-modal"
            style={{ "--tm-accent": inspectTeam.accent || "#e5484d" } as CSSProperties}
          >
            <button
              type="button"
              className="hm-close-btn tm-modal-close"
              aria-label="Fechar"
              onClick={() => setInspectTeam(null)}
            >
              <X size={16} />
            </button>

            <div className="tm-modal-head">
              <span className="tm-card-icon is-lg" aria-hidden="true">
                {(() => {
                  const Icon = inspectTeam.icon;
                  return <Icon size={20} strokeWidth={1.75} />;
                })()}
              </span>
              <div>
                <h3>{inspectTeam.name}</h3>
                <p>{inspectTeam.description}</p>
              </div>
            </div>

            <div className="tm-modal-section-label">
              ESPECIALISTAS DO TIME ({inspectTeam.agents.length})
            </div>

            <ul className="tm-modal-agents">
              {inspectTeam.agents.map((agent, idx) => (
                <li key={agent.name}>
                  <span className="tm-modal-agent-idx">{String(idx + 1).padStart(2, "0")}</span>
                  <div>
                    <strong>{agent.name}</strong>
                    <span>{agent.role}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="tm-modal-footer">
              <span className="tm-modal-price">
                {inspectStatus === "active"
                  ? "Ativo na sua conta"
                  : inspectStatus === "soon"
                    ? "Em preparação"
                    : inspectTeam.price
                      ? `R$ ${inspectTeam.price}/mês`
                      : "Incluso no seu plano"}
              </span>

              {inspectStatus === "active" ? (
                <button
                  type="button"
                  className="tm-cta is-primary"
                  onClick={() => {
                    const target = inspectTeam;
                    setInspectTeam(null);
                    onOpenTeam(target);
                  }}
                >
                  Abrir time no chat <ArrowRight size={14} />
                </button>
              ) : inspectStatus === "available" ? (
                <button
                  type="button"
                  className="tm-cta is-primary"
                  onClick={() => {
                    const target = inspectTeam;
                    setInspectTeam(null);
                    onHireTeam(target);
                  }}
                >
                  Ativar time <ArrowRight size={14} />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
