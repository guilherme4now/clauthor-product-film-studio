
import { useEffect, useRef } from 'react';
import { ArrowRight, FileText } from 'lucide-react';
import { agents, type TimelineMessage } from '@/lib/orchestration-data';

export function CollaborationTimeline({
  messages,
  visibleCount,
}: {
  messages: TimelineMessage[];
  visibleCount: number;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleCount]);

  return (
    <div className="timeline" ref={scrollRef} style={{ maxHeight: '480px', overflowY: 'auto' }}>
      {messages.slice(0, visibleCount).map((msg) => {
        const agent = agents[msg.agentId];
        const handoffAgent = msg.handoffTo ? agents[msg.handoffTo] : null;
        return (
          <div key={msg.id} className="timeline-entry">
            <div
              className={`timeline-marker ${msg.status === 'working' ? 'working' : ''}`}
              style={{ borderColor: agent.color, color: agent.color }}
            />
            <div className="timeline-agent-line">
              <span className="timeline-agent-name" style={{ color: agent.color }}>{agent.name}</span>
              <span className="timeline-agent-role">{agent.role}</span>
              <span className="timeline-activity">{msg.activity}</span>
              <span className="timeline-timestamp mono">{msg.timestamp}</span>
            </div>
            <p className="timeline-text">{msg.text}</p>
            {handoffAgent && (
              <div className="timeline-handoff">
                <ArrowRight size={11} style={{ color: handoffAgent.color }} />
                <span>Handoff para <strong style={{ color: handoffAgent.color }}>{handoffAgent.name}</strong></span>
              </div>
            )}
            {msg.contextRef && (
              <div className="timeline-context-ref">
                <FileText size={10} />
                <span>Contexto: {msg.contextRef.replace(/_/g, ' ')}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
