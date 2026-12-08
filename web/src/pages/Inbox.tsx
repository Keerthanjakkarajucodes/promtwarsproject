import { ArrowRight, Inbox as InboxIcon, PlayCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, ErrorState, InfoBanner, ReportImage, StatusPill, TypeTag } from '../components/Bits';
import { BandBadge, EvidenceList } from '../components/Leads';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { InboxItem } from '../lib/types';
import { useAsync } from '../lib/useAsync';
import { LeadAction } from './ItemDetail';
import { Handover } from '../components/Handover';

type Filter = 'all' | 'needs' | 'progress' | 'done';

function needsYou(i: InboxItem): boolean {
  const m = i.match;
  if (i.role === 'owner' && m.status === 'suggested') return true;
  if (i.role === 'owner' && m.status === 'verifying' && i.verification?.status === 'awaiting_answers') return true;
  if (i.role === 'finder' && m.status === 'verifying' && i.verification?.status === 'awaiting_review') return true;
  if (m.status === 'approved') return true;
  if (m.status === 'handoff' && m.handoff && !m.handoff.confirmedBy.includes(i.role === 'owner' ? m.ownerId : m.finderId)) return true;
  if (m.status === 'handoff' && m.handoff?.reissueRequested && i.role === 'finder') return true;
  return false;
}

function nextStepText(i: InboxItem): string {
  const m = i.match;
  const v = i.verification;
  switch (m.status) {
    case 'suggested': return i.role === 'owner' ? 'Check the evidence. If it looks like yours, prove it privately.' : 'TRACE suggested this lead to the owner. You’ll be asked to review if they claim it.';
    case 'verifying': return v?.status === 'awaiting_review' ? (i.role === 'finder' ? 'The owner answered your private questions. Review and decide.' : 'Your answers were sent. The finder will decide.') : (i.role === 'owner' ? 'Answer 3 private questions about the item.' : 'Waiting for the owner to answer private questions.');
    case 'approved': return 'Claim approved. Agree a safe handover point.';
    case 'handoff': return m.handoff?.tokenUsedAt ? 'Code verified. Owner confirms receipt.' : 'Agree the handover, then use the one-time code.';
    case 'recovered': return 'Back with its owner.';
    case 'declined': return 'The finder could not confirm this lead. The lost report stays open.';
    default: return '';
  }
}

function InboxCard({ item, highlight, onChange }: { item: InboxItem; highlight: boolean; onChange: () => void }) {
  const { match: m, lost, found, role } = item;
  const [open, setOpen] = useState(highlight || (role === 'owner' && m.status === 'suggested'));
  return (
    <article id={`m-${m.id}`} className="card inbox-item" style={highlight ? { borderColor: 'var(--violet-500)' } : undefined} aria-labelledby={`t-${m.id}`}>
      <div className="spread">
        <div className="row" style={{ gap: 8 }}>
          <span className="label quiet">{role === 'owner' ? 'Your lost item' : 'Item you found'}</span>
          {needsYou(item) && <span className="tag" style={{ color: 'var(--violet-300)', background: 'var(--violet-tint)' }}>Needs you</span>}
        </div>
        <BandBadge match={m} />
      </div>
      <div className="inbox-pair">
        {[lost, found].map((r, idx) => (
          <div className="side" key={r.id} style={{ order: idx === 0 ? 0 : 2 }}>
            <div className="lead-thumb"><ReportImage report={r} alt={false} /></div>
            <div className="txt">
              <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><TypeTag type={r.type} /></div>
              <div id={idx === 0 ? `t-${m.id}` : undefined} style={{ fontWeight: 600, marginTop: 4 }}><Link to={`/items/${r.id}`} style={{ color: 'var(--text-primary)', textDecoration: 'none' }}>{r.title}</Link></div>
            </div>
          </div>
        ))}
        <span className="link-ic" style={{ order: 1 }} role="img" aria-label="possibly the same item as"><ArrowRight size={20} aria-hidden="true" /></span>
      </div>
      <div className="spread">
        <div className="row" style={{ gap: 10 }}><StatusPill status={(role === 'owner' ? lost : found).status} /><span className="body-sm muted">{nextStepText(item)}</span></div>
        <div className="row">
          {m.status !== 'approved' && m.status !== 'handoff' && <LeadAction match={m} role={role} onClaimed={onChange} />}
        </div>
      </div>
      {(m.status === 'approved' || m.status === 'handoff') && <Handover match={m} found={found} role={role} onDone={onChange} />}
      {m.status !== 'recovered' && (
        <div>
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: -12 }} aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? 'Hide evidence' : 'Why this lead?'}</button>
          {open && (
            <>
              <EvidenceList evidence={m.evidence} />
              <p className="body-sm muted" style={{ marginTop: 8 }}><strong style={{ color: 'var(--text-primary)' }}>What’s uncertain: </strong>{m.uncertainty}</p>
            </>
          )}
        </div>
      )}
    </article>
  );
}

export function Inbox() {
  const { user, refreshUnread } = useApp();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('all');
  const { data, error, loading, reload } = useAsync(() => api.inbox(), [user?.id]);
  const highlight = params.get('match');
  const items = data?.items ?? [];

  useEffect(() => {
    if (!highlight || loading) return;
    document.getElementById(`m-${highlight}`)?.scrollIntoView({ block: 'center' });
  }, [highlight, loading]);

  const filtered = useMemo(() => items.filter((i) => filter === 'all' || (filter === 'needs' && needsYou(i)) || (filter === 'progress' && !needsYou(i) && i.match.status !== 'recovered') || (filter === 'done' && i.match.status === 'recovered')), [items, filter]);
  const counts = { all: items.length, needs: items.filter(needsYou).length, progress: items.filter((i) => !needsYou(i) && i.match.status !== 'recovered').length, done: items.filter((i) => i.match.status === 'recovered').length };
  const onChange = () => { reload(); refreshUnread(); };

  return (
    <div className="container page" style={{ maxWidth: 880 }}>
      <div className="page-head">
        <h1 className="h1">Match Inbox</h1>
        <p className="muted">Every possible match, claim and handover you’re part of, in one place.</p>
      </div>
      {user?.demo && (
        <div style={{ marginBottom: 24 }}>
          <InfoBanner tone="violet">
            <strong>Demo mode: you are {user.name}</strong> {user.name.startsWith('Aanya') ? '1) Open the AirPods lead and tap “This might be mine”, answer the questions (hints shown for sample data). 2) Switch to Ravi K. to approve and propose the handover. 3) Back as Aanya, agree and show your one-time code. 4) Switch to Help Desk to verify it, then confirm as Aanya.' : user.name.startsWith('Ravi') ? 'Review claims on items you found: approve, ask for more info, or decline. Then propose a safe handover and verify the owner’s code.' : user.name.startsWith('Meera') ? 'See the festival phone: a strong-looking AI lead whose claim the finder declined. AI suggests; people decide.' : 'Switch people from the account menu to play owner, finder or desk.'}
          </InfoBanner>
        </div>
      )}
      <div className="tabs" role="tablist" aria-label="Filter matches">
        {([['all', 'All'], ['needs', 'Needs you'], ['progress', 'In progress'], ['done', 'Recovered']] as [Filter, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>{l} <span className="quiet">{counts[k]}</span></button>
        ))}
      </div>
      {error ? <ErrorState message={error.message} onRetry={reload} />
        : loading ? <div style={{ display: 'grid', gap: 16 }} aria-busy="true">{[0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 180, borderRadius: 16 }} />)}</div>
        : filtered.length === 0 ? (
          <EmptyState icon={<InboxIcon size={48} aria-hidden="true" />} title={items.length === 0 ? 'No matches yet' : 'Nothing here'}
            action={items.length === 0 ? <div className="row" style={{ justifyContent: 'center' }}><Link to="/report" className="btn btn-primary">Report an item</Link><TryDemoLink /></div> : undefined}>
            {items.length === 0 ? 'When TRACE links one of your reports to another, it shows up here with the evidence.' : 'Try another tab.'}
          </EmptyState>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>{filtered.map((i) => <InboxCard key={i.match.id} item={i} highlight={i.match.id === highlight} onChange={onChange} />)}</div>
        )}
    </div>
  );
}

function TryDemoLink() {
  const { switchPersona, user } = useApp();
  if (user?.demo) return null;
  return <button className="btn btn-secondary" onClick={() => switchPersona('aanya')}><PlayCircle size={18} aria-hidden="true" />Try the demo</button>;
}
