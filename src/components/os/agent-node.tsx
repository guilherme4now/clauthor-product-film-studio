
import { agents, statusConfig, type AgentId, type AgentStatus } from '@/lib/orchestration-data';
import { AgentIcon } from './icons';

export function AgentNode({
  agentId,
  status,
  x,
  y,
  radius = 22,
  selected,
  onClick,
}: {
  agentId: AgentId;
  status: AgentStatus;
  x: number;
  y: number;
  radius?: number;
  selected: boolean;
  onClick: (id: AgentId) => void;
}) {
  const agent = agents[agentId];
  const sc = statusConfig[status];
  const isActive = status === 'working' || status === 'completed';

  return (
    <g
      className="workflow-node-group"
      onClick={() => onClick(agentId)}
      role="button"
      aria-label={`${agent.name} — ${agent.role} — ${sc.label}`}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(agentId); } }}
    >
      {/* Outer ring for active/completed */}
      {isActive && (
        <circle
          cx={x}
          cy={y}
          r={radius + 6}
          fill="none"
          stroke={agent.color}
          strokeWidth="1"
          opacity="0.2"
          className="workflow-node-circle"
        />
      )}

      {/* Main node circle */}
      <circle
        cx={x}
        cy={y}
        r={radius}
        fill="#0A0C0F"
        stroke={selected ? agent.color : isActive ? agent.color : '#20242B'}
        strokeWidth={selected ? 1.5 : 1}
        className="workflow-node-circle"
        style={isActive ? { filter: `drop-shadow(0 0 8px ${agent.color}30)` } : undefined}
      />

      {/* Icon placeholder — we render the icon via foreignObject */}
      <foreignObject x={x - 10} y={y - 10} width={20} height={20}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
          <AgentIcon name={agent.icon} size={14} color={isActive || selected ? agent.color : '#606773'} />
        </div>
      </foreignObject>

      {/* Status dot */}
      <circle
        cx={x + radius * 0.72}
        cy={y + radius * 0.72}
        r="4"
        fill="#0A0C0F"
        stroke={sc.color}
        strokeWidth="1.5"
      />
      <circle
        cx={x + radius * 0.72}
        cy={y + radius * 0.72}
        r="2"
        fill={sc.color}
        className={status === 'working' ? 'workflow-flow-dot active' : 'workflow-flow-dot'}
      />

      {/* Labels */}
      <text
        x={x}
        y={y + radius + 18}
        textAnchor="middle"
        className="workflow-node-label"
      >
        {agent.name}
      </text>
      <text
        x={x}
        y={y + radius + 32}
        textAnchor="middle"
        className="workflow-node-role"
      >
        {agent.role}
      </text>
    </g>
  );
}
