import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Scale } from "lucide-react";
import {
  HistoryRunsView,
  mergeHistoryRuns,
  type AgentRunRow,
  type SquadRunRow,
} from "@/components/space/history-runs-view";
import type { TeamTemplate } from "@/lib/product-squads-data";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => Promise.resolve({ data: [] }),
        }),
      }),
    }),
  },
}));

const mockTeams: TeamTemplate[] = [
  {
    id: "squad-juridico",
    name: "Time Jurídico",
    description: "Análise de contratos e riscos.",
    accent: "#dc2626",
    icon: Scale,
    agents: [{ name: "Revisor", role: "Contratos" }],
    briefingExample: "",
    howItWorks: "",
    examples: [],
    executionSteps: [],
    price: 247,
  },
];

describe("mergeHistoryRuns", () => {
  it("prefers squad_runs with real squad_config_id and deduplicates legacy agent_runs 'squad' summary", () => {
    const squadRuns: SquadRunRow[] = [
      {
        id: "sr-1",
        squad_config_id: "squad-juridico",
        status: "completed",
        created_at: "2026-12-03T12:00:00.000Z",
        request_text: "Qual é o objetivo da análise? VER SE O CONTRATO ESTA BOM PRA ASSINAR",
        final_output: "## Análise do contrato\nPontos de atenção encontrados.",
        error_message: null,
        total_tokens: 1200,
      },
    ];
    const agentRuns: AgentRunRow[] = [
      {
        id: "ar-dup",
        agent_slug: "squad",
        status: "completed",
        created_at: "2026-12-03T12:00:30.000Z",
        input_preview: "Qual é o objetivo da análise? VER SE O CONTRATO ESTA BOM PRA ASSINAR",
        output_text: "## Análise do contrato",
        tokens_used: 1200,
      },
    ];

    const merged = mergeHistoryRuns(squadRuns, agentRuns);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe("squad");
    expect(merged[0].agent_slug).toBe("squad-juridico");
    expect(merged[0].output_text).toContain("Pontos de atenção encontrados.");
  });
});

describe("HistoryRunsView", () => {
  it("opens full result modal on click with prompt, output, and rerun action", () => {
    const onOpenTeam = vi.fn();
    const runs = mergeHistoryRuns(
      [
        {
          id: "sr-1",
          squad_config_id: "squad-juridico",
          status: "completed",
          created_at: "2026-12-03T12:00:00.000Z",
          request_text: "VER SE O CONTRATO ESTA BOM PRA ASSINAR",
          final_output: "Cláusula de multa merece revisão antes de assinar.",
          error_message: null,
          total_tokens: 900,
        },
      ],
      [],
    );

    render(
      <HistoryRunsView
        runs={runs}
        search=""
        onSearchChange={vi.fn()}
        allTeams={mockTeams}
        needs={[]}
        subscribedTeamIds={new Set(["squad-juridico"])}
        onOpenTeam={onOpenTeam}
        onSelectNeed={vi.fn()}
        onGoToChat={vi.fn()}
      />,
    );

    // Displays real team name, never raw "squad"
    expect(screen.getByText("Time Jurídico")).toBeInTheDocument();
    expect(screen.queryByText(/^squad$/i)).not.toBeInTheDocument();

    // Clicking "Ver resultado" opens modal with prompt and full output
    fireEvent.click(screen.getByRole("button", { name: /Ver resultado/i }));
    expect(screen.getByRole("dialog", { name: /Resultado de Time Jurídico/i })).toBeInTheDocument();
    expect(screen.getByText("O que você pediu")).toBeInTheDocument();
    expect(screen.getByText("Resultado entregue")).toBeInTheDocument();
    expect(
      screen.getByText(/Cláusula de multa merece revisão antes de assinar/i),
    ).toBeInTheDocument();

    // Clicking "Novo pedido com este time" triggers onOpenTeam
    fireEvent.click(screen.getByRole("button", { name: /Novo pedido com este time/i }));
    expect(onOpenTeam).toHaveBeenCalledWith(mockTeams[0]);
  });
});
