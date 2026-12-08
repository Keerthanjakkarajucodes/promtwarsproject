import { Bot, ScanSearch, ShieldCheck, Waypoints } from 'lucide-react';
import type { ReactNode } from 'react';
import { timeAgo } from '../lib/format';
import type { AgentEvent, AgentName } from '../lib/types';

const AGENT: Record<AgentName, { label: string; icon: ReactNode }> = {
  intake: { label: 'Intake agent', icon: <ScanSearch size={14} aria-hidden="true" /> },
  matcher: { label: 'Matcher agent', icon: <Waypoints size={14} aria-hidden="true" /> },
  verifier: { label: 'Verifier agent', icon: <ShieldCheck size={14} aria-hidden="true" /> },
  coordinator: { label: 'Coordinator agent', icon: <Bot size={14} aria-hidden="true" /> },
};

export function AgentTimeline({ events }: { events: AgentEvent[] }) {
  if (events.length === 0) return <p className="body-sm quiet">No agent activity yet.</p>;
  return (
    <ol className="timeline">
      {events.map((e) => (
        <li key={e.id}>
          <span className={`node ${e.status === 'fallback' ? 'fallback' : ''}`}>{AGENT[e.agent].icon}</span>
          <div>
            <div className="agent">{AGENT[e.agent].label}<span className="mono quiet" style={{ textTransform: 'none', letterSpacing: 0 }}>{timeAgo(e.createdAt)}</span>{e.status === 'fallback' && <span className="chip" style={{ height: 20, fontSize: 11 }}>Rule fallback</span>}</div>
            <p className="msg muted">{e.message}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
