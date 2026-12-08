import { Building2, Check, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, ErrorState, Spinner } from '../components/Bits';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/app-context';
import { dateTime } from '../lib/format';
import { useAsync } from '../lib/useAsync';

/** Lost-and-found desk: verifies one-time recovery codes for handovers at the desk's places. */
export function Desk() {
  const { user, toast } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.deskQueue(), [user?.id]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (error instanceof ApiError && error.status === 403) {
    return <div className="container page narrow"><div className="card card-pad stack"><h1 className="h2">Desk staff only</h1><p className="muted">This screen is for authorised lost-and-found desk staff. In the demo, choose “Help Desk (demo)” from the account menu.</p></div></div>;
  }
  if (error) return <div className="container page"><ErrorState message={error.message} onRetry={reload} /></div>;

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api.deskVerify(code);
      setMsg({ ok: true, text: 'Code verified. Hand the item over and ask the owner to confirm in TRACE.' });
      toast('Code verified.', 'success');
      setCode('');
      reload();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : 'Could not verify the code.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container page" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <span className="label accent">Lost-and-found desk</span>
        <h1 className="h1" style={{ marginTop: 8 }}>Verify a recovery code</h1>
        <p className="muted">The finder already approved the owner’s private answers. The code confirms this is the agreed handover; it doesn’t prove ownership on its own.</p>
      </div>
      <form className="card card-pad form-grid" onSubmit={verify}>
        <div className="field">
          <label htmlFor="desk-code">Code shown by the owner</label>
          <input id="desk-code" className="input mono" autoComplete="off" autoCapitalize="characters" placeholder="XXXXX-XXXXX" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} aria-describedby="desk-msg" aria-invalid={msg?.ok === false} />
        </div>
        <div id="desk-msg" aria-live="polite">{msg && <div role={msg.ok ? 'status' : 'alert'} className={`banner ${msg.ok ? 'banner-info' : 'banner-danger'}`}>{msg.ok ? <Check size={18} aria-hidden="true" /> : <ShieldCheck size={18} aria-hidden="true" />}<div>{msg.text}</div></div>}</div>
        <button className="btn btn-primary" disabled={busy || code.trim().length < 4}>{busy ? 'Checking…' : 'Verify code'}</button>
      </form>
      <h2 className="h3" style={{ margin: '32px 0 12px' }}>Handovers at your desks</h2>
      {loading || !data ? <Spinner label="Loading handovers" /> : data.handovers.length === 0 ? (
        <EmptyState icon={<Building2 size={40} aria-hidden="true" />} title="No desk handovers yet">When a finder and owner agree to hand over at your desk, it appears here.</EmptyState>
      ) : (
        <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {data.handovers.map((h) => (
            <li key={h.matchId} className="card card-pad spread">
              <div><div style={{ fontWeight: 600 }}>{h.title}</div><div className="body-sm quiet">{h.code} · {h.point} · {dateTime(h.time)}</div></div>
              <span className={`pill ${h.verified ? 'pill-recovered' : 'pill-handoff_arranged'}`}>{h.verified ? (h.status === 'recovered' ? 'Recovered' : 'Code verified') : h.codeIssued ? 'Code issued' : 'Waiting for code'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
