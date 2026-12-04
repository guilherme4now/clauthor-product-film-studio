import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Clock, Search, Users, X } from "lucide-react";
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

  // Counts per category tab (based on usable/non-soon + active, respecting search)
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

      if (teamSoon) {
        soon.push(team);
      } else if (teamActive) {
        active.push(team);
      } else {
        available.push(team);
      }
    }

    return { activeList: active, availableList: available, comingSoonList: soon };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams, subscribedTeamIds, hasFullAccess, trimmedSearch, category]);

  const totalVisible = activeList.length + availableList.length + comingSoonList.length;
  const shouldShowSoon = showComingSoon || Boolean(trimmedSearch);

  const renderCard = (team: TeamTemplate, status: "active" | "available" | "soon") => {
    const Icon = team.icon;
    const catLabel = CATEGORY_LABEL[getTeamCategory(team.id)];

    return (
      <article
        key={team.id}
        className={cn(
          "teams-dir-card",
          status === "active" && "is-active",
          status === "soon" && "is-soon",
        )}
      >
        <div className="teams-dir-card-top">
          <span className="teams-dir-icon" aria-hidden="true">
            <Icon size={17} strokeWidth={1.7} />
          </span>

          {status === "active" ? (
            <span className="teams-dir-status is-active">
              <i aria-hidden="true" />
              {team.usesReelsStudio && !subscribedTeamIds.has(team.id) ? "Teste liberado" : "Ativo"}
            </span>
          ) : status === "soon" ? (
            <span className="teams-dir-status is-soon">
              <Clock size={11} aria-hidden="true" />
              Em breve
            </span>
          ) : (
            <span className="teams-dir-price">
              {team.price ? `R$ ${team.price}/mês` : "Incluso"}
            </span>
          )}
        </div>

        <div className="teams-dir-card-body">
          <h3 className="teams-dir-card-title">{team.name}</h3>
          <p className="teams-dir-card-desc">{team.description}</p>
        </div>

        <div className="teams-dir-card-footer">
          <button
            type="button"
            className="teams-dir-meta-btn"
            onClick={() => setInspectTeam(team)}
            title={`Ver ${team.agents.length} especialistas de ${team.name}`}
          >
            <Users size={12} strokeWidth={1.75} aria-hidden="true" />
            <span>{team.agents.length} agentes</span>
            <span className="teams-dir-meta-sep" aria-hidden="true">
              ·
            </span>
            <span>{catLabel}</span>
          </button>

          {status === "active" ? (
            <button
              type="button"
              className="teams-dir-cta is-primary"
              onClick={() => onOpenTeam(team)}
            >
              Usar <ArrowRight size={13} strokeWidth={2} />
            </button>
          ) : status === "available" ? (
            <button
              type="button"
              className="teams-dir-cta is-outline"
              onClick={() => onHireTeam(team)}
            >
              Ativar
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
    <div className="teams-dir">
      {checkoutFeedback && (
        <div
          className={checkoutFeedback.type === "success" ? "auth-success" : "ms-chat-error"}
          role="status"
        >
          {checkoutFeedback.text}
        </div>
      )}

      <div className="teams-dir-header">
        <p className="teams-dir-subtitle">
          Escolha um time pronto para iniciar. Cada time reúne especialistas de IA para uma entrega
          clara.
        </p>
      </div>

      <div className="teams-dir-toolbar">
        <div className="teams-dir-search">
          <Search
            size={15}
            strokeWidth={1.75}
            className="teams-dir-search-icon"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Buscar times ou especialidades"
            placeholder="Buscar time, objetivo ou especialista..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="teams-dir-search-clear"
              aria-label="Limpar busca"
              onClick={() => onSearchChange("")}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="teams-dir-tabs" role="tablist" aria-label="Filtrar times por categoria">
          {CATEGORY_TABS.map((tab) => {
            const count = categoryCounts[tab.id];
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={cn("teams-dir-tab", active && "is-active")}
                onClick={() => onCategoryChange(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="teams-dir-tab-count">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {totalVisible === 0 ? (
        <div className="teams-dir-empty">
          <p className="teams-dir-empty-title">
            {category === "active" && !trimmedSearch
              ? "Nenhum time ativo ainda"
              : "Nenhum time encontrado"}
          </p>
          <p className="teams-dir-empty-sub">
            {trimmedSearch
              ? `Não encontramos resultados para “${search.trim()}”.`
              : category === "active"
                ? "Ative um time para começar a produzir com especialistas de IA."
                : "Nenhum time disponível nesta categoria no momento."}
          </p>
          <button
            type="button"
            className="teams-dir-cta is-outline"
            onClick={() => {
              onSearchChange("");
              onCategoryChange("all");
            }}
          >
            {category === "active" && !trimmedSearch ? "Ver todos os times" : "Limpar filtros"}
          </button>
        </div>
      ) : (
        <div className="teams-dir-sections">
          {activeList.length > 0 && (
            <section className="teams-dir-section" aria-label="Times ativos">
              <div className="teams-dir-section-head">
                <h2>Prontos para usar</h2>
                <span>{activeList.length}</span>
              </div>
              <div className="teams-dir-grid">
                {activeList.map((team) => renderCard(team, "active"))}
              </div>
            </section>
          )}

          {availableList.length > 0 && (
            <section className="teams-dir-section" aria-label="Times disponíveis para ativar">
              <div className="teams-dir-section-head">
                <h2>Disponíveis para ativar</h2>
                <span>{availableList.length}</span>
              </div>
              <div className="teams-dir-grid">
                {availableList.map((team) => renderCard(team, "available"))}
              </div>
            </section>
          )}

          {comingSoonList.length > 0 && (
            <section
              className="teams-dir-section teams-dir-section-soon"
              aria-label="Times em breve"
            >
              <button
                type="button"
                className="teams-dir-soon-toggle"
                aria-expanded={shouldShowSoon}
                onClick={() => setShowComingSoon((prev) => !prev)}
              >
                <span className="teams-dir-soon-toggle-label">
                  <Clock size={13} strokeWidth={1.75} aria-hidden="true" />
                  Em breve
                  <span className="teams-dir-soon-count">{comingSoonList.length}</span>
                </span>
                <ChevronDown
                  size={15}
                  className={cn("teams-dir-soon-chevron", shouldShowSoon && "is-open")}
                  aria-hidden="true"
                />
              </button>

              {shouldShowSoon && (
                <div className="teams-dir-grid">
                  {comingSoonList.map((team) => renderCard(team, "soon"))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {inspectTeam && inspectStatus && (
        <div
          className="ms-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes do time ${inspectTeam.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectTeam(null);
          }}
        >
          <div className="teams-dir-modal">
            <button
              type="button"
              className="teams-dir-modal-close"
              aria-label="Fechar detalhes"
              onClick={() => setInspectTeam(null)}
            >
              <X size={16} />
            </button>

            <div className="teams-dir-modal-head">
              <span className="teams-dir-icon is-lg" aria-hidden="true">
                {(() => {
                  const Icon = inspectTeam.icon;
                  return <Icon size={20} strokeWidth={1.7} />;
                })()}
              </span>
              <div>
                <span className="teams-dir-modal-kicker">
                  {CATEGORY_LABEL[getTeamCategory(inspectTeam.id)]}
                </span>
                <h3>{inspectTeam.name}</h3>
              </div>
            </div>

            <p className="teams-dir-modal-desc">{inspectTeam.description}</p>

            {inspectTeam.howItWorks && (
              <div className="teams-dir-modal-block">
                <span className="teams-dir-modal-label">Como funciona</span>
                <p>{inspectTeam.howItWorks}</p>
              </div>
            )}

            <div className="teams-dir-modal-block">
              <span className="teams-dir-modal-label">
                Especialistas do time ({inspectTeam.agents.length})
              </span>
              <ul className="teams-dir-modal-agents">
                {inspectTeam.agents.map((agent) => (
                  <li key={agent.name}>
                    <strong>{agent.name}</strong>
                    <span>{agent.role}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="teams-dir-modal-footer">
              <span className="teams-dir-modal-price">
                {inspectStatus === "soon"
                  ? "Em preparação"
                  : inspectStatus === "active"
                    ? "Liberado na sua conta"
                    : inspectTeam.price
                      ? `R$ ${inspectTeam.price}/mês · 7 dias grátis`
                      : "Incluso no plano"}
              </span>
              {inspectStatus === "active" ? (
                <button
                  type="button"
                  className="teams-dir-cta is-primary is-lg"
                  onClick={() => {
                    const target = inspectTeam;
                    setInspectTeam(null);
                    onOpenTeam(target);
                  }}
                >
                  Usar este time <ArrowRight size={14} />
                </button>
              ) : inspectStatus === "available" ? (
                <button
                  type="button"
                  className="teams-dir-cta is-primary is-lg"
                  onClick={() => {
                    const target = inspectTeam;
                    setInspectTeam(null);
                    onHireTeam(target);
                  }}
                >
                  Ativar 7 dias grátis <ArrowRight size={14} />
                </button>
              ) : (
                <button type="button" className="teams-dir-cta is-outline is-lg" disabled>
                  Em breve
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
