import { LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app-context';

/**
 * Shown to guests on pages that create or change data. The backend enforces the same rule
 * (guests get 403), so this is only a friendlier explanation, not the security boundary.
 */
export function SignInGate({ children, action }: { children: ReactNode; action: string }) {
  const { user, accountsEnabled, switchPersona } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const kind = user?.kind ?? (user?.demo ? 'demo' : 'guest');
  if (kind !== 'guest') return <>{children}</>;
  const next = encodeURIComponent(location.pathname + location.search);
  return (
    <div className="container page narrow">
      <div className="card card-pad-lg gate">
        <div className="auth-icon" aria-hidden="true"><LockKeyhole size={22} /></div>
        <h1 className="h2">Sign in to {action}</h1>
        <p className="muted">Reports, claims and handovers are linked to your account so only you can manage them. Browsing stays open to everyone.</p>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          {accountsEnabled && <Link to={`/signin?next=${next}`} className="btn btn-primary">Sign in</Link>}
          {accountsEnabled && <Link to={`/signin?mode=signup&next=${next}`} className="btn btn-secondary">Create account</Link>}
          <button className="btn btn-ghost" onClick={async () => { await switchPersona('ravi'); navigate(location.pathname + location.search); }}>
            Try it as demo person Ravi <span className="tag tag-demo" style={{ marginLeft: 6 }}>Demo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
