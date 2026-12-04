import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Megaphone, Scale, Video } from "lucide-react";
import {
  TeamsDirectoryView,
  type TeamDirectoryCategory,
} from "@/components/space/teams-directory-view";
import type { TeamTemplate } from "@/lib/product-squads-data";

const mockTeams: TeamTemplate[] = [
  {
    id: "squad-marketing",
    name: "Time de Marketing",
    description: "Campanhas, posicionamento e anúncios para vender mais.",
    accent: "#ef4444",
    icon: Megaphone,
    agents: [
      { name: "Diretor Geral", role: "Coordenação estratégica" },
      { name: "Analista de Marketing", role: "Oferta e tráfego" },
    ],
    briefingExample: "Campanha de lançamento",
    howItWorks: "Analisa a oferta e monta plano completo de aquisição.",
    examples: [],
    executionSteps: [],
    price: 187,
  },
  {
    id: "squad-juridico",
    name: "Time Jurídico",
    description: "Revisão de contratos e pontos de atenção.",
    accent: "#dc2626",
    icon: Scale,
    agents: [{ name: "Revisor Contratual", role: "Riscos e cláusulas" }],
    briefingExample: "Revisar contrato",
    howItWorks: "Aponta cláusulas críticas antes da assinatura.",
    examples: [],
    executionSteps: [],
    price: 247,
  },
  {
    id: "squad-videos",
    name: "Time de Vídeos",
    description: "Produção de vídeos curtos e roteiros.",
    accent: "#e53e3e",
    icon: Video,
    agents: [{ name: "Roteirista", role: "Ganchos e narrativa" }],
    briefingExample: "Vídeo de produto",
    howItWorks: "Cria roteiros prontos para gravação.",
    examples: [],
    executionSteps: [],
    price: 120,
    comingSoon: true,
  },
];

const getCat = (id: string): Exclude<TeamDirectoryCategory, "all" | "active"> => {
  if (id === "squad-videos") return "creative";
  if (id === "squad-juridico") return "legal";
  return "marketing";
};

describe("TeamsDirectoryView", () => {
  it("separates active, available, and collapses coming-soon teams by default", () => {
    const onOpenTeam = vi.fn();
    const onHireTeam = vi.fn();

    render(
      <TeamsDirectoryView
        teams={mockTeams}
        subscribedTeamIds={new Set(["squad-marketing"])}
        hasFullAccess={false}
        search=""
        onSearchChange={vi.fn()}
        category="all"
        onCategoryChange={vi.fn()}
        getTeamCategory={getCat}
        onOpenTeam={onOpenTeam}
        onHireTeam={onHireTeam}
      />,
    );

    expect(screen.getByText("Prontos para usar")).toBeInTheDocument();
    expect(screen.getByText("Disponíveis para ativar")).toBeInTheDocument();
    expect(screen.getByText("Time de Marketing")).toBeInTheDocument();
    expect(screen.getByText("Time Jurídico")).toBeInTheDocument();

    // Coming soon team is collapsed by default so it does not clutter actionable teams
    expect(screen.queryByText("Time de Vídeos")).not.toBeInTheDocument();

    // Expanding coming soon reveals it
    fireEvent.click(screen.getByRole("button", { name: /Em breve/i }));
    expect(screen.getByText("Time de Vídeos")).toBeInTheDocument();

    // Clicking Usar opens active team, clicking Ativar opens hiring modal
    fireEvent.click(screen.getByRole("button", { name: /Usar/i }));
    expect(onOpenTeam).toHaveBeenCalledWith(mockTeams[0]);

    fireEvent.click(screen.getByRole("button", { name: /^Ativar$/i }));
    expect(onHireTeam).toHaveBeenCalledWith(mockTeams[1]);
  });

  it("opens the team detail modal showing agents without cluttering cards", () => {
    render(
      <TeamsDirectoryView
        teams={mockTeams}
        subscribedTeamIds={new Set(["squad-marketing"])}
        hasFullAccess={false}
        search=""
        onSearchChange={vi.fn()}
        category="all"
        onCategoryChange={vi.fn()}
        getTeamCategory={getCat}
        onOpenTeam={vi.fn()}
        onHireTeam={vi.fn()}
      />,
    );

    // Individual agent roles are not dumped onto the card grid
    expect(screen.queryByText("Coordenação estratégica")).not.toBeInTheDocument();

    // Clicking the agents metadata button opens the clean detail modal
    fireEvent.click(screen.getByTitle(/Ver 2 especialistas de Time de Marketing/i));
    expect(
      screen.getByRole("dialog", { name: /Detalhes do time Time de Marketing/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Diretor Geral")).toBeInTheDocument();
    expect(screen.getByText("Coordenação estratégica")).toBeInTheDocument();
  });

  it("shows a clear empty state with reset action when search has no matches", () => {
    const onSearchChange = vi.fn();
    const onCategoryChange = vi.fn();

    render(
      <TeamsDirectoryView
        teams={mockTeams}
        subscribedTeamIds={new Set()}
        hasFullAccess={false}
        search="inexistente"
        onSearchChange={onSearchChange}
        category="all"
        onCategoryChange={onCategoryChange}
        getTeamCategory={getCat}
        onOpenTeam={vi.fn()}
        onHireTeam={vi.fn()}
      />,
    );

    expect(screen.getByText("Nenhum time encontrado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(onSearchChange).toHaveBeenCalledWith("");
    expect(onCategoryChange).toHaveBeenCalledWith("all");
  });
});
