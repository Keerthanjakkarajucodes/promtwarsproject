import { ArrowLeft, Building2, Clock, Lock, MapPin, Search, Sparkles, Tag, User } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DemoTag, ErrorState, InfoBanner, ReportImage, StatusPill, TypeTag } from '../components/Bits';
import { LeadCard, LeadReveal } from '../components/Leads';
import { AgentTimeline } from '../components/Timeline';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/app-context';
import { CATEGORY_LABEL, windowLabel } from '../lib/format';
import type { Match, Report } from '../lib/types';
import { useAsync } from '../lib/useAsync';
import { placeOfReport } from '../lib/place';
import { NotFound } from './Misc';

export function LeadAction({ match, role, onClaimed }: { match: Match; role: 'owner' | 'finder'; onClaimed?: () => void }) {
  const navigate = useNavigate();
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  if (role === 'owner') {
    if (match.status === 'suggested') {
      const claim = async () => {
        setBusy(true);
        try {
          const { verification } = await api.claim(match.id);
          onClaimed?.();
          navigate(`/verify/${verification.id}`);
        } catch (err) {
          toast(err instanceof ApiError ? err.message : 'Could not start verification.', 'error');
        } finally {
          setBusy(false);
        }
      };
      return <button className="btn btn-primary" onClick={claim} disabled={busy}>{busy ? 'Preparing questions…' : 'This might be mine'}</button>;
    }
    if (match.status === 'verifying' && match.verificationId) return <Link to={`/verify/${match.verificationId}`} className="btn btn-secondary">Continue verification</Link>;
  }
  if (role === 'finder' && match.status === 'verifying' && match.verificationId) return <Link to={`/review/${match.verificationId}`} className="btn btn-primary">Review claim</Link>;
  if (match.status === 'recovered') return <Link to={`/recovered/${match.id}`} className="btn btn-secondary">View recovery</Link>;
  if (match.status === 'approved' || match.status === 'handoff') return <Link to={`/inbox?match=${match.id}`} className="btn btn-primary">Arrange handover</Link>;
  if (match.status === 'declined') return <span className="body-sm quiet">Declined by the finder</span>;
  return <span className="body-sm quiet">Waiting for the owner</span>;
}

export function ItemDetail() {
  const { id = '' } = useParams();
  const { user, meta } = useApp();
  const location = useLocation();
  const { data, error, loading, reload } = useAsync(() => api.report(id), [id, user?.id]);

  if (error instanceof ApiError && error.status === 404) return <NotFound />;
  if (error) return <div className="container page"><ErrorState message={error.message} onRetry={reload} /></div>;
  if (loading || !data) {
    return (
      <div className="container page" aria-busy="true">
        <div className="split-detail"><div className="skeleton" style={{ aspectRatio: '4 / 3', borderRadius: 16 }} /><div style={{ display: 'grid', gap: 16 }}><div className="skeleton" style={{ height: 32, width: '60%' }} /><div className="skeleton" style={{ height: 240 }} /></div></div>
      </div>
    );
  }

  const { report, isOwner, leads, timeline } = data;
  const zone = meta?.zones.find((z) => z.id === report.zoneId)?.name ?? 'Area';
  const place = placeOfReport(meta, report);
  const heldAt = report.heldAt ? place?.handoffPoints.find((h) => h.id === report.heldAt)?.name : undefined;
  const justFiled = Boolean((location.state as { justFiled?: boolean } | null)?.justFiled);
  const a = report.attributes;

  return (
    <div className="container page">
      <Link to="/discover" className="btn btn-ghost btn-sm" style={{ marginBottom: 16, marginLeft: -12 }}><ArrowLeft size={16} aria-hidden="true" />Discover</Link>
      <div className="split-detail">
        <section aria-labelledby="item-title">
          <div className="detail-media" style={{ viewTransitionName: `item-${report.id}` }}><ReportImage report={report} /></div>
          <div className="row" style={{ marginTop: 20, gap: 8 }}><TypeTag type={report.type} /><StatusPill status={report.status} />{report.demo && <DemoTag />}<span className="mono quiet">{report.code}</span></div>
          <h1 id="item-title" className="h1" style={{ marginTop: 12 }}>{report.title}</h1>
          <p className="muted" style={{ marginTop: 8 }}>{report.description}</p>
          <dl className="dl" style={{ marginTop: 24 }}>
            <dt><span className="row" style={{ gap: 6 }}><Tag size={14} aria-hidden="true" />Category</span></dt><dd>{CATEGORY_LABEL[report.category]}</dd>
            <dt><span className="row" style={{ gap: 6 }}><Building2 size={14} aria-hidden="true" />Place</span></dt><dd>{place?.name ?? 'Unknown place'}</dd>
            <dt><span className="row" style={{ gap: 6 }}><MapPin size={14} aria-hidden="true" />Area</span></dt><dd>{zone}</dd>
            {heldAt && <><dt><span className="row" style={{ gap: 6 }}><Lock size={14} aria-hidden="true" />Held at</span></dt><dd>{heldAt}</dd></>}
            <dt><span className="row" style={{ gap: 6 }}><Clock size={14} aria-hidden="true" />{report.type === 'lost' ? 'Went missing' : 'Found'}</span></dt><dd>{windowLabel(report.timeFrom, report.timeTo)}</dd>
            <dt><span className="row" style={{ gap: 6 }}><User size={14} aria-hidden="true" />Reported by</span></dt><dd>{isOwner ? 'You' : report.ownerName}</dd>
          </dl>
          {(a.colour || a.brand || a.material || a.marks?.length) && (
            <div style={{ marginTop: 20 }}>
              <p className="label quiet" style={{ marginBottom: 8 }}>{report.attributesSource === 'ai' ? 'Attributes (suggested by TRACE, confirmed by reporter)' : 'Attributes'}</p>
              <div className="row" style={{ gap: 6 }}>
                {[a.colour, a.brand, a.material, ...(a.marks ?? [])].filter(Boolean).map((t) => <span key={t} className={`chip ${report.attributesSource === 'ai' ? 'chip-ai' : ''}`} style={{ textTransform: 'capitalize' }}>{report.attributesSource === 'ai' && <Sparkles size={12} aria-hidden="true" />}{t}</span>)}
              </div>
            </div>
          )}
          {isOwner && data.private && (data.private.exactLocation || Object.keys(data.private.answers).length > 0) && (
            <div className="private-box" style={{ marginTop: 24 }}>
              <div className="row" style={{ gap: 8 }}><Lock size={16} color="var(--violet-300)" aria-hidden="true" /><span className="label accent">Only you can see this</span></div>
              <dl className="dl" style={{ marginTop: 12, fontSize: 14 }}>
                {data.private.exactLocation && <><dt>Exact spot</dt><dd>{data.private.exactLocation}</dd></>}
                {Object.keys(data.private.answers).length > 0 && <><dt>Private details</dt><dd>{Object.keys(data.private.answers).length} saved for verification</dd></>}
              </dl>
            </div>
          )}
          {!isOwner && <VisitorAction report={report} onClaimed={reload} />}
          {isOwner && report.status !== 'closed' && report.status !== 'recovered' && (
            <CloseReport id={report.id} onClosed={reload} />
          )}
        </section>

        <section aria-labelledby="leads-title">
          {isOwner ? (
            <>
              <div className="spread" style={{ marginBottom: 16 }}>
                <h2 id="leads-title" className="h2">{leads.length ? `${leads.length} possible lead${leads.length > 1 ? 's' : ''}` : 'Leads'}</h2>
                <span className="body-sm quiet">Ranked by TRACE. You decide.</span>
              </div>
              {justFiled && leads.length === 0 && <div style={{ marginBottom: 16 }}><InfoBanner tone="violet">Your report is live. No close match yet. TRACE re-checks every new {report.type === 'lost' ? 'found' : 'lost'} report and will notify you.</InfoBanner></div>}
              {leads.length === 0 ? (
                <div className="card card-pad stack">
                  <Search size={28} color="var(--violet-300)" aria-hidden="true" />
                  <p className="h3">No leads yet</p>
                  <p className="body-sm muted">Tips: add a photo, name the brand and colour, and widen the time window if you’re not sure. TRACE keeps checking new reports automatically.</p>
                </div>
              ) : (
                <LeadReveal deps={[leads.length]}>
                  {leads.map(({ match, report: other }) => (
                    <LeadCard key={match.id} match={match} other={other} action={<LeadAction match={match} role={report.type === 'lost' ? 'owner' : 'finder'} onClaimed={reload} />} />
                  ))}
                </LeadReveal>
              )}
              <div className="card card-pad" style={{ marginTop: 24 }}>
                <h2 className="h3" style={{ marginBottom: 16 }}>Case timeline</h2>
                <AgentTimeline events={timeline} />
              </div>
            </>
          ) : (
            <div className="card card-pad stack">
              <h2 id="leads-title" className="h3">How TRACE protects this report</h2>
              <p className="body-sm muted">Only the approximate area is public. Exact spots, private details and AI match evidence are visible only to the people involved in a case.</p>
              {report.type === 'found' && <p className="body-sm muted">To claim it, you’ll answer questions about details only the owner would know. The finder makes the final decision.</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const CLAIMABLE = ['open', 'possible_match', 'verification_requested'];

/**
 * The action a visitor (not the reporter) sees. Chosen from the report's type and status:
 * a Found report offers "This is mine"; a Lost report offers "I found this". Never the other way round.
 */
export function VisitorAction({ report, onClaimed }: { report: Report; onClaimed?: () => void }) {
  const { user, toast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  if (!CLAIMABLE.includes(report.status)) {
    if (report.status === 'handoff_arranged') return <div className="card card-pad" style={{ marginTop: 24 }}><p className="body-sm muted">This item is being returned to someone who proved it was theirs.</p></div>;
    return null;
  }
  const kind = user?.kind ?? (user?.demo ? 'demo' : 'guest');

  if (report.type === 'found') {
    const claim = async () => {
      if (kind === 'guest') {
        navigate(`/signin?next=${encodeURIComponent(location.pathname)}`);
        return;
      }
      setBusy(true);
      try {
        const { verification } = await api.claimFound(report.id);
        onClaimed?.();
        navigate(`/verify/${verification.id}`);
      } catch (err) {
        toast(err instanceof ApiError ? err.message : 'Could not start verification.', 'error');
      } finally {
        setBusy(false);
      }
    };
    return (
      <div className="card card-pad" style={{ marginTop: 24 }}>
        <p className="h3">Is this yours?</p>
        <p className="body-sm muted" style={{ marginTop: 4 }}>Answer a few private questions about it. Only the finder sees your answers, and the finder decides.</p>
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={claim} disabled={busy}>{busy ? 'Preparing questions…' : 'This is mine'}</button>
        {kind === 'guest' && <p className="body-sm quiet" style={{ marginTop: 8 }}>You’ll be asked to sign in first.</p>}
      </div>
    );
  }

  return (
    <div className="card card-pad" style={{ marginTop: 24 }}>
      <p className="h3">Have you found this?</p>
      <p className="body-sm muted" style={{ marginTop: 4 }}>Report it as found. TRACE checks whether it matches, and the owner proves it’s theirs privately.</p>
      <Link to={`/report/found?from=${report.id}`} className="btn btn-primary" style={{ marginTop: 16 }}>I found this</Link>
    </div>
  );
}

function CloseReport({ id, onClosed }: { id: string; onClosed: () => void }) {
  const { toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = async () => {
    setBusy(true);
    try {
      await api.closeReport(id);
      toast('Report closed.', 'success');
      onClosed();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not close the report.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ marginTop: 24 }}>
      {!confirm ? <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(true)}>Close this report</button> : (
        <div className="banner banner-warn" role="alertdialog" aria-label="Close report">
          <div style={{ flex: 1 }}>
            Close it if it’s no longer needed. Open leads will be dismissed.
            <div className="row" style={{ marginTop: 8 }}><button className="btn btn-danger btn-sm" onClick={close} disabled={busy}>Close report</button><button className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)}>Keep it open</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
