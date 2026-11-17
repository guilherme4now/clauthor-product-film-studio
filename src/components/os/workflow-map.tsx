
import { useState } from 'react';
import { agents, workflowFlow, type AgentId, type AgentStatus } from '@/lib/orchestration-data';
import { AgentNode } from './agent-node';

export function AgentWorkflowMap({
  agentStatuses,
  activeAgent,
  onSelectAgent,
}: {
  agentStatuses: Record<AgentId, AgentStatus>;
  activeAgent: AgentId | null;
  onSelectAgent: (id: AgentId) => void;
}) {
  const [selected, setSelected] = useState<AgentId | null>(activeAgent);

  const nodeSpacing = 160;
  const startX = 80;
  const y = 50;
  const width = startX * 2 + nodeSpacing * (workflowFlow.length - 1);
  const height = 130;

  const handleSelect = (id: AgentId) => {
    setSelected(id);
    onSelectAgent(id);
  };

  const getNodeX = (i: number) => startX + i * nodeSpacing;

  // Determine which connectors are active (from completed/working node to next)
  const getConnectorStatus = (fromIdx: number): 'active' | 'idle' => {
    const fromAgent = workflowFlow[fromIdx];
    const fromStatus = agentStatuses[fromAgent];
    if (fromStatus === 'completed') return 'active';
    return 'idle';
  };

  return (
    <div className="workflow-map">
      <svg className="workflow-map-svg" viewBox={`0 0 ${width} ${height}`} height={height}>
        {/* Request node */}
        <g>
          <rect
            x={8}
            y={y - 12}
            width={48}
            height={24}
            rx={4}
            fill="#0A0C0F"
            stroke="#20242B"
            strokeWidth="1"
          />
          <text x={32} y={y + 3} textAnchor="middle" fontSize="8" fill="#606773" fontWeight="600">
            REQUEST
          </text>
        </g>

        {/* Connectors between agents */}
        {workflowFlow.slice(0, -1).map((_, i) => {
          const fromX = getNodeX(i) + 22;
          const toX = getNodeX(i + 1) - 22;
          const isActive = getConnectorStatus(i) === 'active';
          const midX = (fromX + toX) / 2;
          return (
            <g key={`conn-${i}`}>
              <path
                d={`M ${fromX} ${y} L ${toX} ${y}`}
                className={`workflow-connector ${isActive ? 'active' : ''}`}
              />
              {/* Flow direction indicator */}
              <circle
                cx={isActive ? midX : fromX + 2}
                cy={y}
                r="2"
                className={`workflow-flow-dot ${isActive ? 'active' : ''}`}
              />
            </g>
          );
        })}

        {/* Connector from request to first agent */}
        <path
          d={`M 56 ${y} L ${getNodeX(0) - 22} ${y}`}
          className={`workflow-connector ${getConnectorStatus(-1) === 'active' || agentStatuses[workflowFlow[0]] !== 'idle' ? 'active' : ''}`}
        />

        {/* Result node */}
        <g>
          <rect
            x={width - 58}
            y={y - 12}
            width={50}
            height={24}
            rx={4}
            fill="#0A0C0F"
            stroke={agentStatuses.rafa === 'completed' ? 'rgba(0, 229, 255, 0.3)' : '#20242B'}
            strokeWidth="1"
          />
          <text
            x={width - 33}
            y={y + 3}
            textAnchor="middle"
            fontSize="8"
            fill={agentStatuses.rafa === 'completed' ? '#00E5FF' : '#606773'}
            fontWeight="600"
          >
            RESULT
          </text>
        </g>

        {/* Connector from last agent to result */}
        <path
          d={`M ${getNodeX(workflowFlow.length - 1) + 22} ${y} L ${width - 58} ${y}`}
          className={`workflow-connector ${agentStatuses.rafa === 'completed' ? 'active' : ''}`}
        />

        {/* Agent nodes */}
        {workflowFlow.map((agentId, i) => (
          <AgentNode
            key={agentId}
            agentId={agentId}
            status={agentStatuses[agentId]}
            x={getNodeX(i)}
            y={y}
            selected={selected === agentId}
            onClick={handleSelect}
          />
        ))}
      </svg>
    </div>
  );
}
