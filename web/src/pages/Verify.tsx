import { AlertCircle, Check, CheckCircle2, CircleHelp, Lock, ShieldCheck, XCircle, MinusCircle } from 'lucide-react';
import { useRef, useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorState, ReportImage, Spinner, TypeTag } from '../components/Bits';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { GradeLevel } from '../lib/types';
import { useAsync } from '../lib/useAsync';
import { NotFound } from './Misc';

export function Verify() {
  const { id = '' } = useParams();
  const { user, toast } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.verification(id), [id, user?.id]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, [idx]);
  useEffect(() => {
    document.body.classList.add('has-sticky');
    return () => document.body.classList.remove('has-sticky');
  }, []);

  if (error instanceof ApiError && error.status === 404) return <NotFound />;
  if (error) return <div className="container page"><ErrorState message={error.message} onRetry={reload} /></div>;
  if (loading || !data) return <div className="container page narrow" style={{ display: 'grid', placeItems: 'center' }}><Spinner label="Loading questions" /></div>;

  const v = data.verification;
  if (v.claimantId !== user?.id) {
    return <div className="container page narrow"><div className="card card-pad stack"><h1 className="h2">This verification belongs to the claimant</h1><p className="muted">If you found the item, review the claim instead.</p><Link className="btn btn-primary" to={`/review/${v.id}`}>Review claim</Link></div></div>;
  }

  if (v.status !== 'awaiting_answers') {
    return (
      <div className="container page narrow">
        <div className="card card-pad card-pad-lg stack" role="status">
          <ShieldCheck size={36} color="var(--violet-300)" aria-hidden="true" />
          <h1 className="h2">{v.status === 'approved' ? 'The finder approved your claim' : v.status === 'declined' ? 'The finder couldn’t confirm this claim' : 'Sent to the finder for review'}</h1>
          <p className="muted">{v.status === 'awaiting_review' ? 'TRACE compared your answers with the finder’s private notes. The finder makes the final decision, and you’ll get a notification.' : v.status === 'approved' ? 'Agree a public handover point in your Match Inbox.' : 'Your lost report stays open and TRACE keeps looking.'}</p>
          <Link to={`/inbox?match=${v.matchId}`} className="btn btn-primary">Go to Match Inbox</Link>
        </div>
      </div>
    );
  }

  // After the finder asks for more information, only the new question(s) are asked; earlier answers are kept.
  const pending = v.questions.filter((x) => !v.answers?.[x.id]);
  const q = pending[Math.min(idx, pending.length - 1)];
  const last = idx >= pending.length - 1;
  const set = (val: string) => setAnswers((a) => ({ ...a, [q.id]: val }));
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.answer(v.id, Object.fromEntries(pending.map((x) => [x.id, (answers[x.id] ?? '').trim() || "I don't know"])));
      toast('Answers sent to the finder.', 'success');
      reload();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not send your answers.');
    } finally {
      setBusy(false);
    }
  };
  const go = () => (last ? submit() : setIdx((i) => i + 1));

  return (
    <div className="container page narrow">
      <div className="page-head">
        <span className="label accent">Private verification</span>
        <h1 className="h1" style={{ marginTop: 8 }}>Prove it’s yours</h1>
      </div>
      <div className="card card-pad row" style={{ gap: 16, flexWrap: 'nowrap', marginBottom: 16 }}>
        <div className="lead-thumb" style={{ width: 56, height: 56, flex: 'none' }}><ReportImage report={data.found} /></div>
        <div style={{ minWidth: 0 }}><TypeTag type="found" /><div style={{ fontWeight: 600, marginTop: 4 }}>{data.found.title}</div></div>
      </div>
      <div className="banner banner-violet" style={{ marginBottom: 24 }}>
        <Lock size={18} aria-hidden="true" />
        <div>The finder wrote private details about this item. Answer from memory. Your answers are compared with theirs and shown only to the finder. Never type passwords, PINs, OTPs or ID numbers.</div>
      </div>
      {v.finderNote && (
        <div className="banner banner-info" style={{ marginBottom: 16 }} role="status">
          <CircleHelp size={18} aria-hidden="true" />
          <div><strong>The finder asked for more information.</strong> Your earlier answers are kept; just answer the new question below.</div>
        </div>
      )}
      {data.demoHints && (
        <details className="card card-pad" style={{ marginBottom: 16 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Demo hint (sample data only)</summary>
          <p className="body-sm muted" style={{ marginTop: 8 }}>This is a fictional case, so here are the finder’s notes to help you try the flow: <em>{data.demoHints[q.id] ?? 'no note for this question'}</em></p>
        </details>
      )}
      <form className="card question-card form-grid" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <div className="spread"><span className="progress-text" aria-live="polite">Question {idx + 1} of {pending.length}</span>{v.moreInfoCount ? <span className="body-sm quiet">Follow-up from the finder</span> : null}</div>
        <div className="field">
          <h2 className="h2" tabIndex={-1} ref={headingRef} style={{ outline: 'none' }}><label htmlFor={`ans-${q.id}`}>{q.prompt}</label></h2>
          <textarea id={`ans-${q.id}`} className="textarea" maxLength={300} value={answers[q.id] ?? ''} onChange={(e) => set(e.target.value)} placeholder="Describe what you remember" />
          <span className="helper">Honest “I don’t know” is better than a guess.</span>
        </div>
        {err && <div className="banner banner-danger" role="alert"><AlertCircle size={18} aria-hidden="true" /><div>{err}</div></div>}
        <div className="sticky-actions">
          {idx > 0 ? <button type="button" className="btn btn-ghost btn-lg" onClick={() => setIdx((i) => i - 1)}>Back</button> : <button type="button" className="btn btn-ghost btn-lg" onClick={() => { set("I don't know"); go(); }}>I don’t know</button>}
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>{busy ? 'Checking answers…' : last ? 'Send answers' : 'Next question'}</button>
        </div>
      </form>
    </div>
  );
}

const GRADE: Record<GradeLevel, { icon: React.ReactNode; label: string; cls: string }> = {
  consistent: { icon: <CheckCircle2 size={18} aria-hidden="true" />, label: 'Consistent', cls: 'lvl-match' },
  partly: { icon: <MinusCircle size={18} aria-hidden="true" />, label: 'Partly consistent', cls: 'lvl-partial' },
  not_consistent: { icon: <XCircle size={18} aria-hidden="true" />, label: 'Not consistent', cls: 'lvl-conflict' },
  unanswered: { icon: <CircleHelp size={18} aria-hidden="true" />, label: 'Didn’t know', cls: 'lvl-unknown' },
};

export function Review() {
  const { id = '' } = useParams();
  const { user, toast, refreshUnread } = useApp();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(() => api.verification(id), [id, user?.id]);
  const [busy, setBusy] = useState<null | 'approve' | 'decline' | 'more_info'>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    document.body.classList.add('has-sticky');
    return () => document.body.classList.remove('has-sticky');
  }, []);
  const [ask, setAsk] = useState('');
  const [askErr, setAskErr] = useState<string | null>(null);

  if (error instanceof ApiError && error.status === 404) return <NotFound />;
  if (error) return <div className="container page"><ErrorState message={error.message} onRetry={reload} /></div>;
  if (loading || !data) return <div className="container page narrow" style={{ display: 'grid', placeItems: 'center' }}><Spinner label="Loading claim" /></div>;

  const v = data.verification;
  if (v.finderId !== user?.id) return <div className="container page narrow"><div className="card card-pad stack"><h1 className="h2">Only the finder can review this claim</h1><p className="muted">If you’re using the demo, switch to Ravi K. from the avatar menu.</p></div></div>;

  const decide = async (d: 'approve' | 'decline' | 'more_info') => {
    if (d === 'more_info' && ask.trim().length < 5) {
      setAskErr('Write the question you want the claimant to answer.');
      return;
    }
    setBusy(d);
    try {
      await api.decide(v.id, d, d === 'more_info' ? ask.trim() : undefined);
      refreshUnread();
      if (d === 'more_info') {
        toast('Question sent. You’ll be notified when they answer.', 'success');
        setAsking(false);
        setAsk('');
        reload();
        return;
      }
      toast(d === 'approve' ? 'Approved. Now agree a handover point.' : 'Declined. The owner has been told kindly.', 'success');
      navigate(`/inbox?match=${v.matchId}`);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not save your decision.';
      if (d === 'more_info') setAskErr(msg);
      else toast(msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  const grades = v.grades ?? [];
  const consistent = grades.filter((g) => g.level === 'consistent').length;
  return (
    <div className="container page narrow">
      <div className="page-head">
        <span className="label accent">Review claim</span>
        <h1 className="h1" style={{ marginTop: 8 }}>Is this the owner?</h1>
        <p className="muted">Someone claimed the {data.found.title.toLowerCase()} you found. Here’s how their answers compare with your private notes.</p>
      </div>
      {v.status === 'awaiting_answers' ? (
        <div className="card card-pad stack"><h2 className="h3">Waiting for answers</h2><p className="muted body-sm">{v.finderNote ? `You asked: “${v.finderNote}”. ` : ''}The claimant hasn’t answered yet. You’ll get a notification.</p></div>
      ) : (
        <>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <p className={`h2 summary-${v.summary}`}>{consistent} of {grades.length} answers consistent</p>
            <p className="body-sm muted" style={{ marginTop: 4 }}>{v.summary === 'strong' ? 'Their answers agree with your notes.' : v.summary === 'mixed' ? 'Some answers agree. Read them and decide, or ask in person at handover.' : 'Few answers agree. Decline if you’re not confident.'} {v.gradedBy === 'ai' ? 'Compared by TRACE’s Verifier agent.' : 'Compared with simple text matching (AI offline).'}</p>
            <div style={{ marginTop: 16 }}>
              {v.questions.map((q) => {
                const g = grades.find((x) => x.questionId === q.id);
                const meta = GRADE[g?.level ?? 'unanswered'];
                return (
                  <div key={q.id} className="grade-row">
                    <span className={meta.cls}>{meta.icon}</span>
                    <div>
                      <div className="q">{q.prompt}</div>
                      <div className="a"><span className="quiet">Their answer: </span>{v.answers?.[q.id]}</div>
                      <div className={`r ${meta.cls}`}>{meta.label}<span className="muted"> · {g?.reason}</span></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="banner banner-warn" style={{ marginBottom: 16 }}><AlertCircle size={18} aria-hidden="true" /><div>TRACE can’t prove ownership. Approve only if you’re confident. You can still check in person at the handover.</div></div>
          {v.status === 'awaiting_review' && asking && (
            <div className="card card-pad form-grid" style={{ marginBottom: 16 }}>
              <div className="field">
                <label htmlFor="ask-more">What else would you like to know?</label>
                <textarea id="ask-more" className="textarea" maxLength={200} value={ask} onChange={(e) => { setAsk(e.target.value); setAskErr(null); }} aria-invalid={Boolean(askErr)} aria-describedby="ask-more-help" placeholder="e.g. What is written on the sticker inside the front pocket?" />
                {askErr ? <span className="error" id="ask-more-help" role="alert"><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{askErr}</span>
                  : <span className="helper" id="ask-more-help">Ask about appearance, contents or marks. Never ask for passwords, PINs, OTPs or ID numbers.</span>}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-primary" onClick={() => decide('more_info')} disabled={busy !== null}>{busy === 'more_info' ? 'Sending…' : 'Send question'}</button>
                <button className="btn btn-ghost" onClick={() => { setAsking(false); setAskErr(null); }}>Cancel</button>
              </div>
            </div>
          )}
          {v.status === 'awaiting_review' ? (
            <div className="sticky-actions review-actions">
              <button className="btn btn-danger btn-lg" onClick={() => decide('decline')} disabled={busy !== null}>{busy === 'decline' ? 'Declining…' : 'Decline'}</button>
              {(v.moreInfoCount ?? 0) < 2 && !asking && <button className="btn btn-secondary btn-lg" onClick={() => setAsking(true)} disabled={busy !== null}>Ask for more info</button>}
              <button className="btn btn-primary btn-lg" onClick={() => decide('approve')} disabled={busy !== null}><Check size={18} aria-hidden="true" />{busy === 'approve' ? 'Approving…' : 'Approve handover'}</button>
            </div>
          ) : <Link to={`/inbox?match=${v.matchId}`} className="btn btn-primary">{v.status === 'approved' ? 'Go to handover' : 'Back to inbox'}</Link>}
        </>
      )}
    </div>
  );
}
