import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import {
  IconContactSheet,
  IconDirectorMark,
  IconFrame,
  IconPetMark,
} from '@/components/studio/studio-icons';
import {
  searchChatTeams,
  type ChatDiscoveryFilter,
  type ChatTeamItem,
} from '@/lib/chat/chat-teams';

function TeamTriggerIcon({ team }: { team?: ChatTeamItem }) {
  if (!team) return <IconDirectorMark size={14} strokeWidth={1.55} />;
  if (team.albumId === 'pets' || /pet/i.test(team.id) || /pet/i.test(team.name)) {
    return <IconPetMark size={14} strokeWidth={1.55} />;
  }
  if (team.mode === 'studio') {
    return <IconContactSheet size={13} strokeWidth={1.55} />;
  }
  if (team.mode === 'ad-team' || team.mode === 'reels' || team.mode === 'influencer') {
    return <IconFrame size={14} strokeWidth={1.55} />;
  }
  return <IconDirectorMark size={14} strokeWidth={1.55} />;
}

const DISCOVERY_TABS: Array<{ id: ChatDiscoveryFilter; label: string }> = [
  { id: 'em_alta', label: 'Em alta' },
  { id: 'recomendados', label: 'Recomendados' },
  { id: 'populares', label: 'Mais populares' },
  { id: 'novos', label: 'Novos' },
  { id: 'all', label: 'Todos' },
];

export function ChatTeamSelector({
  teams,
  selectedTeamId,
  onSelectTeam,
  openExternal,
  onOpenChange,
  compact = false,
}: {
  teams: ChatTeamItem[];
  selectedTeamId: string;
  onSelectTeam: (team: ChatTeamItem) => void;
  openExternal?: boolean;
  onOpenChange?: (open: boolean) => void;
  compact?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openExternal ?? internalOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      setInternalOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChatDiscoveryFilter>('em_alta');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? teams[0],
    [teams, selectedTeamId],
  );

  const results = useMemo(() => {
    // When user types a search query, search across all teams automatically
    const activeFilter = query.trim() ? 'all' : filter;
    return searchChatTeams(teams, query, activeFilter);
  }, [teams, query, filter]);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => inputRef.current?.focus(), 30);
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  const handleChoose = (team: ChatTeamItem) => {
    onSelectTeam(team);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="cts-root" ref={rootRef} data-tour="team-selector">
      <button
        type="button"
        className={`cts-trigger ${open ? 'is-open' : ''} ${compact ? 'is-compact' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Selecionar time especializado ou deixar no modo automático"
        onClick={() => setOpen(!open)}
      >
        <TeamTriggerIcon team={selectedTeam} />
        <span className="cts-trigger-name">{selectedTeam?.name ?? 'Modo Automático'}</span>
        <ChevronDown size={13} strokeWidth={1.7} className="cts-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div className="cts-popover" role="dialog" aria-label="Selecionar time no Chat">
          <div className="cts-search-row">
            <Search size={14} strokeWidth={1.65} aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar: publicidade, vídeos, marketing, vendas..."
              aria-label="Pesquisar times por nome ou especialidade"
            />
            {query && (
              <button type="button" className="cts-clear" aria-label="Limpar busca" onClick={() => setQuery('')}>
                <X size={13} />
              </button>
            )}
          </div>

          {!query.trim() && (
            <div className="cts-filter-row" role="tablist" aria-label="Descoberta de times">
              {DISCOVERY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  className={`cts-filter-pill ${filter === tab.id ? 'is-active' : ''}`}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="cts-list" role="listbox" aria-label="Lista de times">
            {results.length === 0 ? (
              <div className="cts-empty">Nenhum time encontrado para “{query}”.</div>
            ) : (
              results.map((team) => {
                const isSelected = team.id === selectedTeamId;
                return (
                  <div
                    key={team.id}
                    role="option"
                    aria-selected={isSelected}
                    className={`cts-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleChoose(team)}
                  >
                    <div className="cts-item-body">
                      <div className="cts-item-head">
                        <strong>{team.name}</strong>
                        {team.badge && <span className="cts-item-badge">{team.badge}</span>}
                      </div>
                      <span className="cts-item-spec">{team.specialty}</span>
                      <p className="cts-item-desc">{team.shortDescription}</p>
                    </div>
                    <button
                      type="button"
                      className={`cts-select-btn ${isSelected ? 'is-selected' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleChoose(team);
                      }}
                    >
                      {isSelected ? (
                        <>
                          <Check size={12} /> Ativo
                        </>
                      ) : (
                        'Selecionar'
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
