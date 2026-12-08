import { useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState, ReportImage, Spinner } from '../components/Bits';
import { AgentTimeline } from '../components/Timeline';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useGsap } from '../lib/motion';
import { useAsync } from '../lib/useAsync';

function duration(fromIso: string, toIso: string): string {
  const mins = Math.max(1, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  return h < 48 ? `${h} h ${mins % 60} min` : `${Math.round(h / 24)} days`;
}

/** The thread closes into a ring: the only celebratory moment in TRACE. */
function SuccessMark() {
  const ref = useRef<SVGSVGElement>(null);
  const scope = useRef<Element | null>(null);
  useGsap(scope, (gsap, el) => {
    const path = el.querySelector<SVGPathElement>('[data-trail]');
    if (!path || typeof path.getTotalLength !== 'function') return;
    const len = path.getTotalLength();
    gsap.timeline()
      .fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' })
      .from('[data-ring]', { scale: 0.5, opacity: 0, transformOrigin: 'center', duration: 0.3, ease: 'back.out(2)' })
      .fromTo('[data-ring-fill]', { fill: '#8B7CF6' }, { fill: '#5FD39A', duration: 0.3 })
      .from('[data-check]', { opacity: 0, scale: 0.6, transformOrigin: 'center', duration: 0.25 }, '-=0.1')
      .from('[data-rise]', { opacity: 0, y: 12, duration: 0.32, stagger: 0.06, ease: 'power3.out' }, '-=0.1');
  }, []);
  const setRef = (node: SVGSVGElement | null) => {
    ref.current = node;
    scope.current = node?.parentElement ?? null;
  };
  return (
    <svg ref={setRef} width="160" height="96" viewBox="0 0 160 96" aria-hidden="true" style={{ margin: '0 auto', display: 'block' }}>
      <path data-trail d="M8 80 C 30 70, 40 52, 64 52 S 92 56, 100 48" fill="none" stroke="#8B7CF6" strokeWidth="3" strokeLinecap="round" />
      <g data-ring>
        <circle data-ring-fill cx="124" cy="40" r="24" fill="#5FD39A" fillOpacity="0.2" stroke="#5FD39A" strokeWidth="3" />
        <path data-check d="M113 40l8 8 15-16" fill="none" stroke="#F4F2F8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Recovered() {
  const { id = '' } = useParams();
  const { user } = useApp();
  const { data, error, loading, reload } = useAsync(async () => {
    const m = await api.match(id);
    const detail = await api.report(m.match.ownerId === user?.id ? m.lost.id : m.found.id);
    return { ...m, timeline: detail.timeline };
  }, [id, user?.id]);

  if (error) return <div className="container page"><ErrorState message={error.message} onRetry={reload} /></div>;
  if (loading || !data) return <div className="container page" style={{ display: 'grid', placeItems: 'center' }}><Spinner label="Loading" /></div>;
  const { match, lost, found } = data;
  const recovered = match.status === 'recovered';
  return (
    <div className="container page">
      <div className="card recovered">
        <SuccessMark />
        <h1 className="display-l" data-rise>{recovered ? 'Back where it belongs.' : 'Almost there.'}</h1>
        <p className="muted" data-rise>{recovered ? `${lost.title} was reported lost and is now with its owner.` : 'Both people need to confirm the handover in the Match Inbox.'}</p>
        <div className="thumb" data-rise><ReportImage report={found} /></div>
        <p className="mono quiet" data-rise>{lost.code} · recovered {duration(lost.createdAt, match.updatedAt)} after it was reported</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 24 }} data-rise>
          <Link to="/" className="btn btn-primary">Done</Link>
          <Link to="/my-reports" className="btn btn-secondary">My Reports</Link>
        </div>
      </div>
      {data.timeline.length > 0 && (
        <div className="card card-pad narrow" style={{ marginTop: 24 }}>
          <h2 className="h3" style={{ marginBottom: 16 }}>How this case was solved</h2>
          <AgentTimeline events={data.timeline} />
        </div>
      )}
    </div>
  );
}
