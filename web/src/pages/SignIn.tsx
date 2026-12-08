import { AlertCircle, Eye, EyeOff, Info, LockKeyhole } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Spinner } from '../components/Bits';
import { useApp } from '../lib/app-context';
import { authErrorMessage, sendReset } from '../lib/firebase';

type Mode = 'signin' | 'signup';
type Errors = Partial<Record<'name' | 'email' | 'password', string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Client-side checks for a fast, clear response; Firebase and the backend still enforce their own rules. */
export function validateAuth(mode: Mode, v: { name: string; email: string; password: string }): Errors {
  const e: Errors = {};
  if (mode === 'signup') {
    if (v.name.trim().length < 2) e.name = 'Enter your name (at least 2 characters).';
    else if (v.name.trim().length > 40) e.name = 'Keep your name under 40 characters.';
  }
  if (!v.email.trim()) e.email = 'Enter your email address.';
  else if (!EMAIL.test(v.email.trim())) e.email = 'Enter a valid email address, like name@college.edu.';
  if (!v.password) e.password = 'Enter your password.';
  else if (mode === 'signup' && (v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password))) e.password = 'Use at least 8 characters, including a letter and a number.';
  return e;
}

/** Only allow in-app redirects after sign-in. */
const safeNext = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : '/my-reports');

export function SignIn() {
  const { user, accountsEnabled, signIn, signUp, switchPersona } = useApp();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const mode: Mode = params.get('mode') === 'signup' ? 'signup' : 'signin';
  const next = safeNext(params.get('next'));
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const uid = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const setMode = (m: Mode) => {
    setErrors({});
    setFormError(null);
    setNotice(null);
    const p = new URLSearchParams(params);
    if (m === 'signup') p.set('mode', 'signup');
    else p.delete('mode');
    setParams(p, { replace: true });
  };
  const up = (k: keyof typeof values, v: string) => {
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    setNotice(null);
    const errs = validateAuth(mode, values);
    setErrors(errs);
    const first = (['name', 'email', 'password'] as const).find((k) => errs[k]);
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const me = mode === 'signup' ? await signUp(values.name, values.email, values.password) : await signIn(values.email, values.password);
      navigate(next, { replace: true, state: { welcome: me.name } });
    } catch (err) {
      setFormError(authErrorMessage(err));
      setValues((s) => ({ ...s, password: '' }));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setFormError(null);
    if (!EMAIL.test(values.email.trim())) {
      setErrors({ email: 'Enter your email above first, then choose “Forgot password?”.' });
      document.getElementById(`${uid}-email`)?.focus();
      return;
    }
    try {
      await sendReset(values.email);
    } catch {
      /* Same message either way, so this form can't be used to check which emails have accounts. */
    }
    setNotice('If an account exists for that email, a reset link is on its way.');
  };

  if (user?.kind === 'account') {
    return (
      <div className="container page narrow">
        <div className="card card-pad-lg stack">
          <h1 className="h2">You’re signed in</h1>
          <p className="muted">Signed in as {user.name}{user.email ? ` (${user.email})` : ''}.</p>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <Link to="/my-reports" className="btn btn-primary">Go to My Reports</Link>
            <Link to="/report" className="btn btn-secondary">Report an item</Link>
          </div>
        </div>
      </div>
    );
  }

  const describedBy = (k: keyof Errors, helper?: boolean) => (errors[k] ? `${uid}-${k}-err` : helper ? `${uid}-${k}-help` : undefined);

  return (
    <div className="container page auth-page">
      <div className="card card-pad-lg auth-card">
        <div className="auth-icon" aria-hidden="true"><LockKeyhole size={22} /></div>
        <h1 className="h2" ref={headingRef}>{mode === 'signup' ? 'Create your TRACE account' : 'Sign in to TRACE'}</h1>
        <p className="muted body-sm">{mode === 'signup' ? 'Your reports, leads and handovers stay linked to you.' : 'Pick up your reports, leads and handovers.'}</p>

        <div className="tabs auth-tabs" role="tablist" aria-label="Account">
          <button role="tab" type="button" aria-selected={mode === 'signin'} onClick={() => setMode('signin')}>Sign in</button>
          <button role="tab" type="button" aria-selected={mode === 'signup'} onClick={() => setMode('signup')}>Create account</button>
        </div>

        {!accountsEnabled && (
          <div className="banner banner-warn" role="status"><Info size={18} aria-hidden="true" /><span>Accounts aren’t switched on for this deployment yet. You can still explore with the labelled demo.</span></div>
        )}
        {formError && <div className="banner banner-danger" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{formError}</span></div>}
        {notice && <div className="banner banner-info" role="status"><Info size={18} aria-hidden="true" /><span>{notice}</span></div>}

        <form className="stack" onSubmit={submit} noValidate aria-busy={busy}>
          {mode === 'signup' && (
            <div className="field">
              <label htmlFor={`${uid}-name`}>Your name</label>
              <input id={`${uid}-name`} className="input" autoComplete="name" maxLength={40} value={values.name} onChange={(e) => up('name', e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy('name', true)} />
              {errors.name ? <span className="error" id={`${uid}-name-err`}><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{errors.name}</span>
                : <span className="helper" id={`${uid}-name-help`}>Others see only your first name and last initial.</span>}
            </div>
          )}
          <div className="field">
            <label htmlFor={`${uid}-email`}>Email</label>
            <input id={`${uid}-email`} className="input" type="email" inputMode="email" autoComplete="email" maxLength={120} value={values.email} onChange={(e) => up('email', e.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={describedBy('email')} />
            {errors.email && <span className="error" id={`${uid}-email-err`}><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{errors.email}</span>}
          </div>
          <div className="field">
            <div className="spread">
              <label htmlFor={`${uid}-password`} className="field-label">Password</label>
              {mode === 'signin' && accountsEnabled && <button type="button" className="link-btn body-sm" onClick={reset}>Forgot password?</button>}
            </div>
            <div className="input-wrap">
              <input id={`${uid}-password`} className="input" type={showPw ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} maxLength={128} value={values.password} onChange={(e) => up('password', e.target.value)} aria-invalid={Boolean(errors.password)} aria-describedby={describedBy('password', mode === 'signup')} />
              <button type="button" className="icon-btn input-adorn" aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw} onClick={() => setShowPw((s) => !s)}>
                {showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            {errors.password ? <span className="error" id={`${uid}-password-err`}><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{errors.password}</span>
              : mode === 'signup' && <span className="helper" id={`${uid}-password-help`}>At least 8 characters, with a letter and a number.</span>}
          </div>
          <button className="btn btn-primary btn-lg" type="submit" disabled={busy || !accountsEnabled}>
            {busy ? <><Spinner /> {mode === 'signup' ? 'Creating account…' : 'Signing in…'}</> : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <div className="auth-demo">
          <span className="tag tag-demo">Demo</span>
          <p className="body-sm muted">Just looking? Explore as Aanya, a fictional student with sample data. Demo people are shared and aren’t real accounts.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={async () => { await switchPersona('aanya'); navigate('/inbox?demo=1'); }}>Try the demo</button>
        </div>
      </div>
    </div>
  );
}
