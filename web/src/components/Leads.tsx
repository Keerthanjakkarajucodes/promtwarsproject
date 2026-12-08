import { AlertTriangle, Camera, Clock, FileText, MapPin, ShieldQuestion } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BAND_LABEL, LEVEL_LABEL, SIGNAL_LABEL } from '../lib/format';
import { useGsap } from '../lib/motion';
import type { Evidence, EvidenceSignal, Match, Report } from '../lib/types';
import { DemoTag, ReportImage, TypeTag } from './Bits';

const SIGNAL_ICON: Record<EvidenceSignal, ReactNode> = {
  photo: <Camera size={18} aria-hidden="true" />, description: <FileText size={18} aria-hidden="true" />,
  time: <Clock size={18} aria-hidden="true" />, place: <MapPin size={18} aria-hidden="true" />,
};

export function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  return (
    <ul className="evidence" aria-label="Evidence for this lead">
      {evidence.map((e) => (
        <li key={e.signal}>
          <span className={`dot dot-${e.level}`} aria-hidden="true" />
          <span>
            <span className="sig" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>{SIGNAL_ICON[e.signal]}{SIGNAL_LABEL[e.signal]}</span>
            <span className={`lvl lvl-${e.level}`}>{LEVEL_LABEL[e.level]}</span>
          </span>
          <span className="reason muted">{e.reason}</span>
        </li>
      ))}
    </ul>
  );
}

export function BandBadge({ match }: { match: Match }) {
  return <span className={`band band-${match.band}`}>{BAND_LABEL[match.band]} <span className="mono" style={{ fontSize: 12 }}>· {match.score}</span></span>;
}

export function LeadCard({ match, other, action }: { match: Match; other: Report; action?: ReactNode }) {
  return (
    <article className={`card lead ${match.band}`} data-lead aria-label={`${BAND_LABEL[match.band]}, score ${match.score} of 100: ${other.title}`}>
      <div className="lead-head">
        <div className="lead-thumb"><ReportImage report={other} /></div>
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}><TypeTag type={other.type} />{other.demo && <DemoTag />}<span className="mono quiet">{other.code}</span></div>
          <Link to={`/items/${other.id}`} className="h3" style={{ color: 'var(--text-primary)', textDecoration: 'none', display: 'block', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{other.title}</Link>
        </div>
        <BandBadge match={match} />
      </div>
      <div className="score-bar" role="img" aria-label={`Score ${match.score} out of 100`}><span data-bar style={{ width: `${match.score}%` }} /></div>
      <EvidenceList evidence={match.evidence} />
      <div className="uncertain"><AlertTriangle size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2, color: 'var(--warning)' }} /><span><strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>What’s uncertain: </strong>{match.uncertainty}</span></div>
      <div className="spread" style={{ marginTop: 16 }}>
        <span className="disclaimer"><ShieldQuestion size={14} aria-hidden="true" />{match.source === 'ai' ? 'Compared by TRACE’s Gemini matcher.' : 'Basic match: photos not compared (AI offline).'} You decide.</span>
        {action}
      </div>
    </article>
  );
}

/** Staggered, restrained reveal of lead cards and their score bars. */
export function LeadReveal({ children, deps }: { children: ReactNode; deps: unknown[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useGsap(ref, (gsap) => {
    gsap.from('[data-lead]', { opacity: 0, y: 12, duration: 0.32, stagger: 0.08, ease: 'power3.out' });
    gsap.from('[data-bar]', { scaleX: 0, transformOrigin: 'left center', duration: 0.6, delay: 0.15, stagger: 0.08, ease: 'power2.out' });
  }, deps, true);
  return <div ref={ref} style={{ display: 'grid', gap: 16 }}>{children}</div>;
}
