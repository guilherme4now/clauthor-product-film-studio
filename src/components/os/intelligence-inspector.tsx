
import { useState } from 'react';
import {
  agents, agentList, timelineMessages, contextArtifacts, executionInsights,
  type AgentId,
} from '@/lib/orchestration-data';
import { X } from 'lucide-react';

export function IntelligenceInspector({
  selectedAgent,
  visibleMessages,
  open,
  onClose,
}: {
  selectedAgent: AgentId | null;
  visibleMessages: number;
  open?: boolean;
  onClose?: () => void;
}) {
  const [expandedCtx, setExpandedCtx] = useState<string | null>(null);

  const getActivityForAgent = (agentId: AgentId) => {
    const msgs = timelineMessages.filter((m) => m.agentId === agentId);
    const visible = msgs.filter((_, i) => {
      const globalIdx = timelineMessages.indexOf(msgs[i]);
      return globalIdx < visibleMessages;
    });
    return visible;
  };

  return (
    <aside className={`inspector ${open ? 'open' : ''}`}>
      {onClose && (
        <button
          className="inspector-close"
          onClick={onClose}
          aria-label="Fechar inspetor"
        >
          <X size={16} />
        </button>
      )}
      {/* Agent Activity */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span className="inspector-section-title">Agent Activity</span>
        </div>
        <div className="inspector-section-body">
          {agentList.map((agent) => {
            const agentMsgs = getActivityForAgent(agent.id);
            const lastMsg = agentMsgs[agentMsgs.length - 1];
            const isSelected = selectedAgent === agent.id;
            const status = lastMsg ? lastMsg.status : 'idle';
            const statusColor = status === 'completed' ? agent.color : status === 'working' ? '#FF1744' : '#606773';
            return (
              <div key={agent.id} className={`agent-activity-item ${isSelected ? 'selected' : ''}`}>
                <span
                  className="agent-activity-dot"
                  style={{ borderColor: statusColor, background: status === 'idle' ? 'transparent' : statusColor }}
                />
                <div className="agent-activity-info">
                  <div className="agent-activity-name">{agent.name}</div>
                  <div className="agent-activity-role">{agent.role}</div>
                  <div className="agent-activity-status" style={{ color: statusColor }}>
                    {lastMsg ? lastMsg.activity.toUpperCase() : 'IDLE'}
                  </div>
                  {lastMsg && (
                    <div className="agent-activity-task">{lastMsg.text.slice(0, 60)}...</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Shared Context */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span className="inspector-section-title">Shared Context</span>
        </div>
        <div className="inspector-section-body">
          {contextArtifacts.map((art) => (
            <div
              key={art.id}
              className={`ctx-artifact ${expandedCtx === art.id ? 'expanded' : ''}`}
              onClick={() => setExpandedCtx(expandedCtx === art.id ? null : art.id)}
              role="button"
              tabIndex={0}
              aria-expanded={expandedCtx === art.id}
            >
              <div className="ctx-artifact-header">
                <span className="ctx-artifact-label">{art.label}</span>
                <span className={`ctx-artifact-badge ${art.verified ? 'verified' : 'demo'}`}>
                  {art.verified ? 'VERIFIED' : 'DEMO'}
                </span>
              </div>
              <p className="ctx-artifact-content">{art.content}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Execution Insights */}
      <div className="inspector-section">
        <div className="inspector-section-header">
          <span className="inspector-section-title">Execution Insights</span>
        </div>
        <div className="inspector-section-body">
          {executionInsights.map((insight) => (
            <div key={insight.label} className="exec-insight-row">
              <span className="exec-insight-label">{insight.label}</span>
              <span className={`exec-insight-value ${insight.type === 'status' ? 'mono' : ''}`}>
                {insight.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
