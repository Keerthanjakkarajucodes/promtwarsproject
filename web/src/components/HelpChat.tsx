import { ArrowUp, BookOpen, Info, MessageCircleQuestion, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type ChatReply } from '../lib/api';
import { CATEGORY_LABEL } from '../lib/format';
import { Spinner } from './Bits';

const MAX = 500;
const SUGGESTIONS = [
  'How do I report a lost item?',
  'How does AI matching work?',
  'How do I prove an item is mine?',
  'Are exact locations public?',
  'Are any laptops reported lost?',
  'How do I create an account?',
];

/** Shown when the help service can't be reached at all (offline or server asleep). */
const OFFLINE_FAQ = [
  { q: 'Report an item', a: 'Choose Report, then “I lost something” or “I found something”.', to: '/report' },
  { q: 'Leads and verification', a: 'On a found report choose “This is mine”, or use a lead in your Match Inbox, then answer private questions. The finder decides.', to: '/inbox' },
  { q: 'Privacy', a: 'Exact locations and verification answers are never public.', to: '/discover' },
];

interface Msg { role: 'user' | 'assistant'; text: string; reply?: ChatReply; offline?: boolean }

export function HelpChat() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('chat-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('chat-open');
    };
  }, [open]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, busy]);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('trace:help', onOpen);
    return () => window.removeEventListener('trace:help', onOpen);
  }, []);

  function close() {
    setOpen(false);
    launcherRef.current?.focus();
  }

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    if (clean.length > MAX) {
      setError(`Keep your question under ${MAX} characters.`);
      return;
    }
    setError(null);
    const history: Msg[] = [...msgs, { role: 'user', text: clean }];
    setMsgs(history);
    setInput('');
    setBusy(true);
    try {
      const reply = await api.chat(history.slice(-8).map(({ role, text: t }) => ({ role, text: t.slice(0, MAX) })));
      setMsgs((m) => [...m, { role: 'assistant', text: reply.answer, reply }]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) setError(err.message);
      else if (err instanceof ApiError && err.status === 400) setError(err.message);
      else setMsgs((m) => [...m, { role: 'assistant', text: 'I can’t reach TRACE right now, so here are the basics.', offline: true }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send(input);
    }
  };

  return (
    <>
      <button ref={launcherRef} className="chat-launcher" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <MessageCircleQuestion size={20} aria-hidden="true" /><span>Ask TRACE</span>
      </button>
      {open && (
        <>
          <div className="chat-backdrop" onClick={close} aria-hidden="true" />
          <section className="chat-panel" role="dialog" aria-modal="false" aria-labelledby={`${uid}-t`}>
            <header className="chat-head">
              <div>
                <h2 className="h3" id={`${uid}-t`} style={{ fontSize: 16 }}>Ask TRACE</h2>
                <p className="body-sm quiet">Answers come from the TRACE guide and public reports only.</p>
              </div>
              <button className="icon-btn" aria-label="Close help" onClick={close}><X size={18} aria-hidden="true" /></button>
            </header>

            <div className="chat-log" ref={listRef} aria-live="polite" aria-relevant="additions" aria-busy={busy}>
              {msgs.length === 0 && (
                <div className="chat-empty">
                  <p className="muted body-sm">Ask about reporting, matching, verification, handovers or your account. Try one of these:</p>
                  <div className="chat-suggest">
                    {SUGGESTIONS.map((q) => <button key={q} type="button" className="choice-chip" onClick={() => void send(q)}>{q}</button>)}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={`chat-msg ${m.role}`}>
                  <span className="sr-only">{m.role === 'user' ? 'You said:' : 'TRACE said:'}</span>
                  <div className="chat-bubble">{m.text}</div>
                  {m.reply && m.reply.reports.length > 0 && (
                    <ul className="chat-reports" aria-label="Public reports">
                      {m.reply.reports.map((r) => (
                        <li key={r.id}>
                          <Link to={`/items/${r.id}`} className="chat-report" onClick={() => setOpen(false)}>
                            <span className="row" style={{ gap: 6 }}>
                              <span className={`tag tag-${r.type}`}>{r.type === 'lost' ? 'Lost' : 'Found'}</span>
                              {r.sample && <span className="tag tag-demo">Sample</span>}
                              <span className="body-sm quiet">{CATEGORY_LABEL[r.category]}</span>
                            </span>
                            <span className="chat-report-title">{r.title}</span>
                            <span className="body-sm quiet">{r.area} · reported {r.reportedOn}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {m.reply && m.reply.sources.some((s) => s.link) && (
                    <div className="chat-sources">
                      {m.reply.sources.filter((s) => s.link).map((s) => (
                        <Link key={s.id} to={s.link!.to} className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}><BookOpen size={14} aria-hidden="true" />{s.link!.label}</Link>
                      ))}
                    </div>
                  )}
                  {m.reply?.mode === 'fallback' && <p className="chat-note"><Info size={12} aria-hidden="true" /> The AI assistant is busy, so this answer comes straight from the TRACE guide.</p>}
                  {m.offline && (
                    <ul className="chat-offline">
                      {OFFLINE_FAQ.map((f) => <li key={f.q}><Link to={f.to} onClick={() => setOpen(false)}>{f.q}</Link>: {f.a}</li>)}
                    </ul>
                  )}
                </div>
              ))}
              {busy && <div className="chat-msg assistant"><div className="chat-bubble chat-typing"><Spinner label="TRACE is answering" /> Checking the guide…</div></div>}
            </div>

            <form className="chat-form" onSubmit={onSubmit}>
              {error && <p className="chat-error" role="alert">{error}</p>}
              <label htmlFor={`${uid}-in`} className="sr-only">Your question</label>
              <div className="chat-input-row">
                <textarea id={`${uid}-in`} ref={inputRef} className="textarea chat-input" rows={1} maxLength={MAX} placeholder="Ask a question…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown} aria-describedby={`${uid}-hint`} />
                <button type="submit" className="btn btn-primary chat-send" disabled={busy || !input.trim()} aria-label="Send question"><ArrowUp size={18} aria-hidden="true" /></button>
              </div>
              <p id={`${uid}-hint`} className="chat-hint">Don’t share passwords, PINs or private item details here. {input.length > MAX - 100 && <span>{MAX - input.length} characters left.</span>}</p>
            </form>
          </section>
        </>
      )}
    </>
  );
}
