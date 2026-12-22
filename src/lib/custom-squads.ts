import { Bot } from 'lucide-react';
import type { TeamTemplate } from '@/lib/product-squads-data';

export type CustomSquadRow = {
  id: string;
  name: string;
  description: string;
  objective: string;
  agents: string[];
  coming_soon?: boolean;
};

export function buildCustomTeamTemplate(row: CustomSquadRow, agentNames: Map<string, string>): TeamTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description || row.objective,
    accent: '#0f766e',
    icon: Bot,
    agents: row.agents.map((id) => ({ name: agentNames.get(id) ?? id, role: id })),
    briefingExample: row.objective,
    howItWorks: 'Seu time personalizado planeja as etapas e cada agente executa a sua parte antes da revisão final.',
    examples: [],
    executionSteps: ['Planejamento pelo coordenador', 'Execução por cada agente', 'Revisão final'],
    isCustom: true,
    comingSoon: row.coming_soon === true,
    price: 0,
  };
}
