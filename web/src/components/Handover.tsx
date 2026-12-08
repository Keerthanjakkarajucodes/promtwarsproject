import { Building2, Check, KeyRound, MapPin, QrCode, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/app-context';
import { dateTime, toLocalInput } from '../lib/format';
import { placeOfReport } from '../lib/place';
import type { Match, Report } from '../lib/types';

/**
 * Safe handover: one person proposes a point configured for the place, the other agrees, then the owner
 * gets a one-time recovery code. The finder (or a staffed desk) verifies it. The code confirms the agreed
 * handover; it does not prove ownership (the finder's approval did that).
 */
export function Handover({ match, found, role, onDone }: { match: Match; found: Report; role: 'owner' | 'finder'; onDone: () => void }) {
  const { meta, user, toast } = useApp();
  const place = placeOfReport(meta, found);
  const points = (place?.handoffPoints ?? []).filter((p) => !found.heldAt || p.id === found.heldAt);
  const [pointId, setPointId] = useState(match.handoff?.zoneId ?? points[0]?.id ?? '');
  const [time, setTime] = useState(() => toLocalInput(new Date(Date.now() + 60 * 60_000)));
  const [busy, setBusy] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const h = match.handoff;
  const point = place?.handoffPoints.find((p) => p.id === h?.zoneId);
  const me = user?.id ?? '';

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast(ok, 'success');
      onDone();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Something went wrong.', 'error');
    } finally {
      setBusy(null);
    }
  };

  if (match.status === 'handoff' && h && !changing) {
    const agreed = !h.agreedBy || (h.agreedBy.includes(match.ownerId) && h.agreedBy.includes(match.finderId));
    const iAgreed = !h.agreedBy || h.agreedBy.includes(me);
    return (
      <div className="card card-pad handover" style={{ background: 'var(--surface-2)' }}>
        <div className="row" style={{ gap: 8 }}>
          {h.method === 'desk' ? <Building2 size={16} color="var(--violet-300)" aria-hidden="true" /> : <MapPin size={16} color="var(--violet-300)" aria-hidden="true" />}
          <strong>{point?.name ?? 'Handover point'}</strong><span className="muted">· {dateTime(h.time)}</span>
        </div>
        <p className="body-sm quiet" style={{ marginTop: 4 }}>{h.method === 'desk' ? `Staffed desk${point?.hours ? ` · ${point.hours}` : ''}. The desk checks the owner’s code.` : 'Public meeting point. The finder checks the owner’s code.'}</p>

        <ol className="handover-steps" aria-label="Handover progress">
          <li data-done={agreed}><Users size={14} aria-hidden="true" />Both agree the time and place</li>
          <li data-done={Boolean(h.tokenIssuedAt || h.tokenUsedAt)}><KeyRound size={14} aria-hidden="true" />Owner gets a one-time code</li>
          <li data-done={Boolean(h.tokenUsedAt)}><ShieldCheck size={14} aria-hidden="true" />{h.method === 'desk' ? 'Desk' : 'Finder'} verifies the code</li>
          <li data-done={h.confirmedBy.includes(match.ownerId)}><Check size={14} aria-hidden="true" />Owner confirms they got it back</li>
        </ol>

        {!agreed && (iAgreed
          ? <p className="body-sm muted">Waiting for the {role === 'owner' ? 'finder' : 'owner'} to agree.</p>
          : <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-primary" onClick={() => run('agree', () => api.agreeHandoff(match.id), 'Agreed. The owner can now get a recovery code.')} disabled={busy !== null}>Agree to this handover</button>
              <button className="btn btn-ghost" onClick={() => setChanging(true)}>Suggest another</button>
            </div>)}

        {agreed && role === 'owner' && !h.tokenUsedAt && <OwnerCode match={match} busy={busy} run={run} />}
        {agreed && role === 'finder' && !h.tokenUsedAt && <FinderVerify match={match} busy={busy} run={run} />}

        {h.tokenUsedAt && role === 'owner' && !h.confirmedBy.includes(me) && (
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => run('confirm', () => api.confirm(match.id), 'Recovered. Case closed.')} disabled={busy !== null}>I got it back</button>
        )}
        {h.tokenUsedAt && (role === 'finder' || h.confirmedBy.includes(me)) && match.status === 'handoff' && (
          <p className="row body-sm" style={{ gap: 6, color: 'var(--success)', marginTop: 12 }}><Check size={16} aria-hidden="true" />Code verified{role === 'finder' ? '. Waiting for the owner to confirm.' : '.'}</p>
        )}
      </div>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = points.find((x) => x.id === pointId);
    void run('propose', () => api.handoff(match.id, { zoneId: pointId, method: p?.kind === 'desk' && p.staffed ? 'desk' : 'meet', time: new Date(time).toISOString() }), 'Handover proposed. The other person needs to agree.').then(() => setChanging(false));
  };
  return (
    <form className="card card-pad form-grid" style={{ background: 'var(--surface-2)', gap: 16 }} onSubmit={submit}>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label" style={{ marginBottom: 4 }}>Safe handover point at {place?.name ?? 'this place'}</legend>
        <p className="body-sm quiet" style={{ marginBottom: 8 }}>{found.heldAt ? 'The item is already at this desk, so the handover happens there.' : 'Only points configured for this place. A staffed desk is safest where there is one. Exact spots and contact details stay private.'}</p>
        <div className="radio-cards">
          {points.map((p) => (
            <label key={p.id} className="radio-card">
              <input type="radio" name={`hz-${match.id}`} value={p.id} checked={pointId === p.id} onChange={() => setPointId(p.id)} />
              <span><span style={{ display: 'block' }}>{p.name}</span><span className="body-sm quiet">{p.kind === 'desk' && p.staffed ? `Staffed desk${p.hours ? ` · ${p.hours}` : ''}` : 'Public meeting point'}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`ht-${match.id}`}>Time</label>
        <input id={`ht-${match.id}`} type="datetime-local" className="input" value={time} min={toLocalInput(new Date())} onChange={(e) => setTime(e.target.value)} required />
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn btn-primary" disabled={busy !== null || !pointId}>{busy ? 'Sending…' : 'Propose handover'}</button>
        {changing && <button type="button" className="btn btn-ghost" onClick={() => setChanging(false)}>Cancel</button>}
      </div>
    </form>
  );
}

type Run = (key: string, fn: () => Promise<unknown>, ok?: string) => Promise<void>;

function OwnerCode({ match, busy, run }: { match: Match; busy: string | null; run: Run }) {
  const h = match.handoff!;
  const [shown, setShown] = useState<{ code: string; expiresAt: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);
  const { toast } = useApp();
  // Not followed by a reload: the code is shown only once, so it must stay on screen.
  const issue = async () => {
    setIssuing(true);
    try {
      setShown(await api.issueCode(match.id));
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not create your code.', 'error');
    } finally {
      setIssuing(false);
    }
  };
  useEffect(() => {
    if (!shown) return;
    let cancelled = false;
    import('qrcode').then((QR) => QR.toDataURL(shown.code, { margin: 1, width: 200 })).then((url) => { if (!cancelled) setQr(url); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [shown]);

  if (shown) {
    return (
      <div className="code-box" role="status">
        <p className="label accent">Your one-time recovery code</p>
        <p className="code-text" aria-label={`Code ${shown.code.split('').join(' ')}`}>{shown.code}</p>
        {qr && <img src={qr} alt="QR code of your recovery code" width={160} height={160} className="code-qr" />}
        <p className="body-sm muted">Show this at the handover. Expires {dateTime(shown.expiresAt)}. It works once and is shown only now, so keep this screen open or write it down. Never share it before you meet.</p>
      </div>
    );
  }
  if (h.tokenIssuable || !h.tokenIssuedAt) {
    return (
      <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={busy !== null || issuing} onClick={issue}>
        <QrCode size={18} aria-hidden="true" />Show my recovery code
      </button>
    );
  }
  return (
    <div style={{ marginTop: 12 }}>
      <p className="body-sm muted">{h.reissueRequested ? 'New code requested. Waiting for the finder to approve it.' : 'Your code was shown once. Bring it to the handover.'}</p>
      {!h.reissueRequested && (
        <button className="btn btn-ghost btn-sm" style={{ marginLeft: -12 }} disabled={busy !== null} onClick={() => run('reissue', () => api.requestReissue(match.id), 'Request sent. The finder must approve a new code.')}>
          <RefreshCw size={14} aria-hidden="true" />Lost or expired? Request a new code
        </button>
      )}
    </div>
  );
}

function FinderVerify({ match, busy, run }: { match: Match; busy: string | null; run: Run }) {
  const h = match.handoff!;
  const [code, setCode] = useState('');
  const id = `code-${match.id}`;
  if (h.reissueRequested) {
    return (
      <div className="banner banner-warn" style={{ marginTop: 12 }}>
        <RefreshCw size={18} aria-hidden="true" />
        <div>
          The owner lost their code and asked for a new one. Approve only if you still want to hand over to this person. The old code stops working.
          <div className="row" style={{ marginTop: 8 }}><button className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => run('approve', () => api.approveReissue(match.id), 'New code approved.')}>Approve new code</button></div>
        </div>
      </div>
    );
  }
  if (!h.tokenIssuedAt) return <p className="body-sm muted" style={{ marginTop: 12 }}>The owner will show you a one-time code at the handover.{h.method === 'desk' ? ' The desk can verify it for you.' : ''}</p>;
  return (
    <form className="row" style={{ gap: 8, marginTop: 12, alignItems: 'flex-end', flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); void run('verify', () => api.verifyCode(match.id, code), 'Code verified. Hand the item over.'); }}>
      <div className="field" style={{ flex: '1 1 200px' }}>
        <label htmlFor={id}>Owner’s recovery code</label>
        <input id={id} className="input mono" autoComplete="off" autoCapitalize="characters" placeholder="XXXXX-XXXXX" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      <button className="btn btn-primary" disabled={busy !== null || code.trim().length < 4}>Verify code</button>
    </form>
  );
}
