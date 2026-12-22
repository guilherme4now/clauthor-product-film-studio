import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, Clock, RefreshCw, Search, X } from "lucide-react";
import type { TeamTemplate } from "@/lib/product-squads-data";
import { cn } from "@/lib/utils";
import { teamDirectoryHref, type DirectoryAgent } from "@/lib/space/team-directory-links";

export type TeamDirectoryCategory = "all" | "active" | "creative" | "marketing" | "legal";

const CATEGORY_TABS: Array<{ id: TeamDirectoryCategory; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "active", label: "Ativos" },
  { id: "creative", label: "Criação & Vídeo" },
  { id: "marketing", label: "Vendas & Ads" },
  { id: "legal", label: "Jurídico & Gestão" },
];

interface TeamsDirectoryViewProps {
  teams: TeamTemplate[];
  catalogAgents?: DirectoryAgent[];
  catalogError?: string;
  authenticated?: boolean;
  onRefreshCatalog?: () => void;
  inspectedTeamId?: string | null;
  inspectedAgentId?: string | null;
  onInspectTeam?: (id: string) => void;
  onInspectAgent?: (id: string) => void;
  onCloseInspector?: () => void;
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
  catalogAgents = [], catalogError, authenticated, onRefreshCatalog,
  inspectedTeamId, inspectedAgentId, onInspectTeam, onInspectAgent, onCloseInspector,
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
  const [localInspectTeam, setLocalInspectTeam] = useState<TeamTemplate | null>(null);
  const inspectTeam = onInspectTeam ? teams.find((team) => team.id === inspectedTeamId) ?? null : localInspectTeam;
  const inspectAgent = catalogAgents.find((agent) => agent.id === inspectedAgentId);
  const setInspectTeam = (team: TeamTemplate | null) => {
    if (onInspectTeam && team) onInspectTeam(team.id);
    else if (onCloseInspector && !team) onCloseInspector();
    else setLocalInspectTeam(team);
  };

  useEffect(() => {
    if (!inspectTeam && !inspectAgent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInspectTeam(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspectTeam, inspectAgent, onCloseInspector]);

  const isTeamSoon = (team: TeamTemplate) => Boolean(team.comingSoon) && !hasFullAccess;
  const isTeamActive = (team: TeamTemplate) =>
    !isTeamSoon(team) && (hasFullAccess || subscribedTeamIds.has(team.id));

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
      if (active) counts.active += 1;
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
  const visibleAgents = catalogAgents.filter((agent) => !trimmedSearch || [agent.name, agent.description, agent.function].some((value) => value.toLowerCase().includes(trimmedSearch)));
  const shouldShowSoon = showComingSoon || Boolean(trimmedSearch);

  const renderCard = (team: TeamTemplate, status: "active" | "available" | "soon") => {
    const Icon = team.icon;
    return (
      <article
        key={team.id}
        className={cn("min-team-card", status === "soon" && "is-soon")}
        onClick={() => {
          if (status === "active") onOpenTeam(team);
          else setInspectTeam(team);
        }}
      >
        <div className="min-team-head">
          <span className="min-team-icon" aria-hidden="true">
            <Icon size={17} strokeWidth={1.65} className="min-team-icon-svg" />
          </span>

          <div className="min-team-title-col">
            <h3>{team.name}</h3>
            <span className="min-team-meta">
              {status === "active" && (
                <span className="min-live-pill">
                  <i className="min-live-dot" aria-hidden="true" />
                  Ativo
                </span>
              )}
              {status === "available" && team.price && <span>R$ {team.price}/mês</span>}
              {status === "soon" && (
                <span className="min-soon-pill">
                  <Clock size={10} aria-hidden="true" /> Em breve
                </span>
              )}
              <span>· {team.agents.length} agentes</span>
            </span>
          </div>
        </div>

        <p className="min-team-desc">{team.description}</p>

        <div className="min-team-foot">
          <button
            type="button"
            className="min-text-btn"
            onClick={(e) => {
              e.stopPropagation();
              setInspectTeam(team);
            }}
          >
            Ver composição
          </button>

          {status !== "soon" && (
            <button
              type="button"
              className={cn("min-team-action", status === "active" && "is-primary")}
              onClick={(e) => {
                e.stopPropagation();
                if (status === "active") onOpenTeam(team);
                else onHireTeam(team);
              }}
            >
              {status === "active" ? (
                <>
                  Abrir <ArrowUpRight size={13} className="min-action-arrow" />
                </>
              ) : (
                "Ativar"
              )}
            </button>
          )}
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
    <div className="min-page tm-page">
      {checkoutFeedback && (
        <div
          className={checkoutFeedback.type === "success" ? "auth-success" : "ms-chat-error"}
          role="status"
        >
          {checkoutFeedback.text}
        </div>
      )}

      {/* Calm, Organized Top Bar */}
      <header className="min-header">
        <div className="min-header-title">
          <h2>Agentes &amp; Times</h2>
          <span>{categoryCounts.active} ativos</span>
        </div>

        <div className="min-search">
          <Search size={14} strokeWidth={1.75} className="min-search-icon" aria-hidden="true" />
          <input
            type="text"
            aria-label="Buscar times"
            placeholder="Buscar time ou especialista…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="min-search-clear"
              aria-label="Limpar busca"
              onClick={() => onSearchChange("")}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </header>

      {authenticated && (
        <div className="min-section-label">
          <button type="button" className="min-text-btn" onClick={onRefreshCatalog}>
            <RefreshCw size={13} /> Atualizar catálogo
          </button>
          {catalogError && <p role="alert">{catalogError}</p>}
        </div>
      )}
      {((inspectedTeamId && !inspectTeam) || (inspectedAgentId && !inspectAgent)) && !catalogError && (
        <p role="status" className="min-section-label">Item não disponível nesta conta. <button type="button" className="min-text-btn" onClick={onCloseInspector}>Voltar ao catálogo</button></p>
      )}
      {inspectAgent && (
        <section className="min-section" aria-label="Detalhes do especialista">
          <article className="min-team-card">
            <h3>{inspectAgent.name}</h3>
            <p className="min-team-desc">{inspectAgent.description}</p>
            <p className="min-team-meta">{inspectAgent.function}</p>
            <p className="min-team-desc">Os especialistas trabalham através dos times habilitados para sua conta.</p>
            <button type="button" className="min-text-btn" onClick={onCloseInspector}>Voltar ao catálogo</button>
          </article>
        </section>
      )}

      {/* Clean Underline Tab Rail */}
      <nav className="min-tabs" role="tablist" aria-label="Categorias de times">
        {CATEGORY_TABS.map((tab) => {
          const isSelected = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={cn("min-tab", isSelected && "is-active")}
              onClick={() => onCategoryChange(tab.id)}
            >
              {tab.label}
              <span>{categoryCounts[tab.id]}</span>
            </button>
          );
        })}
      </nav>

      {totalVisible === 0 ? (
        <div className="min-empty">
          <p>{visibleAgents.length ? "Nenhum time encontrado. Veja os especialistas abaixo." : "Nenhum time encontrado."}</p>
          <button
            type="button"
            className="min-text-btn"
            onClick={() => {
              onSearchChange("");
              onCategoryChange("all");
            }}
          >
            Mostrar todos os times
          </button>
        </div>
      ) : (
        <div className="min-sections">
          {activeList.length > 0 && (
            <section className="min-section" aria-label="Times ativos">
              <div className="min-section-label">Ativos</div>
              <div className="min-team-grid">
                {activeList.map((team) => renderCard(team, "active"))}
              </div>
            </section>
          )}

          {availableList.length > 0 && (() => {
            const growthTeams = availableList.filter((t) => getTeamCategory(t.id) !== "legal");
            const corpTeams = availableList.filter((t) => getTeamCategory(t.id) === "legal");
            const shouldSplit = category === "all" && growthTeams.length > 0 && corpTeams.length > 0;
            return (
              <section className="min-section" aria-label="Times disponíveis">
                <div className="min-section-label">Disponíveis</div>
                {shouldSplit ? (
                  <>
                    <div className="min-team-grid">
                      {growthTeams.map((team) => renderCard(team, "available"))}
                    </div>
                    <div className="min-section-label" style={{ marginTop: 18 }}>
                      Gestão Empresarial
                    </div>
                    <div className="min-team-grid">
                      {corpTeams.map((team) => renderCard(team, "available"))}
                    </div>
                  </>
                ) : (
                  <div className="min-team-grid">
                    {availableList.map((team) => renderCard(team, "available"))}
                  </div>
                )}
              </section>
            );
          })()}

          {comingSoonList.length > 0 && (
            <section className="min-section" aria-label="Próximos lançamentos">
              <button
                type="button"
                className="min-collapse-btn"
                aria-expanded={shouldShowSoon}
                onClick={() => setShowComingSoon((v) => !v)}
              >
                <span>Em breve ({comingSoonList.length})</span>
                <ChevronDown size={14} className={cn("min-chevron", shouldShowSoon && "is-open")} />
              </button>
              {shouldShowSoon && (
                <div className="min-team-grid">
                  {comingSoonList.map((team) => renderCard(team, "soon"))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {authenticated && visibleAgents.length > 0 && (
        <section className="min-section" aria-label="Catálogo de agentes" style={{ marginTop: 24 }}>
          <div className="min-section-label">Especialistas cadastrados</div>
          <div className="min-team-grid">
            {visibleAgents.map((agent) => (
              <article className="min-team-card" key={agent.id}>
                <div className="min-team-title-col"><h3>{agent.name}</h3></div>
                <p className="min-team-desc">{agent.description}</p>
                <div className="min-team-foot">
                  <a className="min-text-btn" href={teamDirectoryHref(null, agent.id)} onClick={(event) => {
                    if (onInspectAgent && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                      event.preventDefault(); onInspectAgent(agent.id);
                    }
                  }}>Ver especialista <ArrowUpRight size={13} /></a>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Team details */}
      {inspectTeam && inspectStatus && (
        <div
          className="min-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Composição de ${inspectTeam.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectTeam(null);
          }}
        >
          <aside className="min-drawer">
            <div className="min-drawer-head">
              <div>
                <h3>{inspectTeam.name}</h3>
                <p>{inspectTeam.description}</p>
              </div>
              <button
                type="button"
                className="min-icon-btn"
                aria-label="Fechar"
                onClick={() => setInspectTeam(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="min-drawer-body">
              <a className="min-text-btn" href={teamDirectoryHref(inspectTeam.id)}>Link direto do time <ArrowUpRight size={13} /></a>
              <div className="min-section-label">Especialistas ({inspectTeam.agents.length})</div>
              <ol className="min-agent-list">
                {inspectTeam.agents.map((agent, idx) => (
                  <li key={agent.name}>
                    <span className="min-agent-num">{String(idx + 1).padStart(2, "0")}</span>
                    <div>
                      <strong>{agent.name}</strong>
                      <span>{agent.role}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="min-drawer-foot">
              <span className="min-drawer-price">
                {inspectStatus === "active"
                  ? "Ativo na sua conta"
                  : inspectStatus === "soon"
                    ? "Em preparação"
                    : inspectTeam.price
                      ? `R$ ${inspectTeam.price}/mês`
                      : "Incluso no plano"}
              </span>
              {inspectStatus === "active" ? (
                <button
                  type="button"
                  className="min-primary-btn"
                  onClick={() => {
                    const target = inspectTeam;
                    setInspectTeam(null);
                    onOpenTeam(target);
                  }}
                >
                  Abrir no chat <ArrowUpRight size={14} />
                </button>
              ) : inspectStatus === "available" ? (
                <button
                  type="button"
                  className="min-primary-btn"
                  onClick={() => {
                    const target = inspectTeam;
                    setInspectTeam(null);
                    onHireTeam(target);
                  }}
                >
                  Ativar time <ArrowUpRight size={14} />
                </button>
              ) : null}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
