import { Bell, CheckCircle2, Compass, FolderOpen, Inbox, Info, Plus, X, AlertCircle, Search, Sparkles, ShieldCheck, Handshake, PackageCheck } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { initials, timeAgo } from '../lib/format';
import type { Notification } from '../lib/types';
import { LogoMark } from './Logo';
import { Spinner } from './Bits';
import { HelpChat } from './HelpChat';

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOut();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onOut();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, onOut, active]);
}

export const NOTIF_ICON: Record<string, ReactNode> = {
  lead: <Sparkles size={16} aria-hidden="true" />,
  verification_ready: <ShieldCheck size={16} aria-hidden="true" />,
  approved: <CheckCircle2 size={16} aria-hidden="true" />,
  declined: <Info size={16} aria-hidden="true" />,
  handoff: <Handshake size={16} aria-hidden="true" />,
  recovered: <PackageCheck size={16} aria-hidden="true" />,
  more_info: <ShieldCheck size={16} aria-hidden="true" />,
};

export function NotificationList({ items, onNavigate }: { items: Notification[]; onNavigate?: () => void }) {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {items.map((n) => (
        <li key={n.id}>
          <Link to={n.link} className={`notif ${n.read ? '' : 'unread'}`} onClick={onNavigate}>
            <span className="ic">{NOTIF_ICON[n.type] ?? <Bell size={16} aria-hidden="true" />}</span>
            <span>
              <span className="t" style={{ display: 'block' }}>{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</span>
              <span className="b" style={{ display: 'block' }}>{n.body}</span>
            </span>
            <span className="when">{timeAgo(n.createdAt)}{!n.read && <span className="unread-dot" aria-hidden="true" />}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Bellpopover() {
  const { unread, refreshUnread, user } = useApp();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);

  useEffect(() => {
    if (!open) return;
    setItems(null);
    api.notifications().then((r) => setItems(r.notifications.slice(0, 6))).catch(() => setItems([]));
  }, [open, user?.id]);

  const markAll = async () => {
    await api.markRead().catch(() => undefined);
    setItems((list) => list?.map((n) => ({ ...n, read: true })) ?? null);
    refreshUnread();
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="count-dot" aria-hidden="true">{unread}</span>}
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Notifications">
          <div className="spread" style={{ padding: '8px 12px' }}>
            <span className="h3" style={{ fontSize: 15 }}>Notifications</span>
            {unread > 0 && <button className="btn btn-ghost btn-sm" onClick={markAll}>Mark all as read</button>}
          </div>
          {items === null ? <div style={{ padding: 24, display: 'grid', placeItems: 'center' }}><Spinner label="Loading notifications" /></div>
            : items.length === 0 ? <p className="body-sm quiet" style={{ padding: '12px 12px 16px' }}>Nothing yet. TRACE will tell you when a lead or claim needs you.</p>
            : <NotificationList items={items} onNavigate={() => setOpen(false)} />}
          <div className="menu-sep" />
          <Link to="/notifications" className="menu-item" onClick={() => setOpen(false)}>See all notifications</Link>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { user, switchPersona, signOut, accountsEnabled } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  useClickOutside(ref, () => setOpen(false), open);
  if (!user) return null;
  const kind = user.kind ?? (user.demo ? 'demo' : 'guest');
  const choose = async (p: 'aanya' | 'ravi' | 'meera' | 'desk' | 'guest') => {
    setOpen(false);
    await switchPersona(p);
    if (p === 'desk') navigate('/desk');
  };
  const goSignIn = (mode?: 'signup') => {
    setOpen(false);
    const next = location.pathname.startsWith('/signin') ? '/my-reports' : location.pathname + location.search;
    navigate(`/signin?${mode ? 'mode=signup&' : ''}next=${encodeURIComponent(next)}`);
  };
  const personas = [
    { key: 'aanya' as const, name: 'Aanya S.', role: 'Lost AirPods (owner)' },
    { key: 'ravi' as const, name: 'Ravi K.', role: 'Found items (finder)' },
    { key: 'meera' as const, name: 'Meera P.', role: 'Festival-goer (declined claim)' },
    { key: 'desk' as const, name: 'Help Desk (demo)', role: 'Verifies codes at desks' },
  ];
  const status = kind === 'account' ? 'Signed in' : kind === 'demo' ? 'Demo person' : 'Browsing as guest';
  return (
    <div ref={ref} style={{ position: 'relative' }} className="account-chip">
      {kind !== 'account' && accountsEnabled && (
        <button className="btn btn-secondary btn-sm hide-mobile" onClick={() => goSignIn()}>Sign in</button>
      )}
      <button className="icon-btn" style={{ width: 'auto', padding: '0 4px', gap: 8, display: 'inline-flex' }} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label={`Account menu. ${status}${kind === 'guest' ? '' : `: ${user.name}`}`}>
        <span className={`avatar ${kind === 'demo' ? 'avatar-demo' : ''}`} aria-hidden="true">{kind === 'guest' ? '?' : initials(user.name)}</span>
      </button>
      {open && (
        <div className="popover menu" role="menu" aria-label="Account">
          <div style={{ padding: '10px 12px' }}>
            <div className="row" style={{ gap: 8 }}>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{kind === 'guest' ? 'Guest' : user.name}</span>
              {kind === 'demo' && <span className="tag tag-demo">Demo</span>}
            </div>
            <span className="body-sm quiet" style={{ display: 'block' }}>
              {kind === 'account' ? user.email ?? 'Signed in' : kind === 'demo' ? 'Shared demo person, not a real account' : 'Sign in to report items and claim leads'}
            </span>
          </div>
          {kind === 'account' ? (
            <button role="menuitem" className="menu-item" onClick={async () => { setOpen(false); await signOut(); navigate('/'); }}>Sign out</button>
          ) : accountsEnabled ? (
            <>
              <button role="menuitem" className="menu-item" onClick={() => goSignIn()}>Sign in</button>
              <button role="menuitem" className="menu-item" onClick={() => goSignIn('signup')}>Create account</button>
            </>
          ) : null}
          <div className="menu-sep" />
          <div className="label quiet" style={{ padding: '8px 12px' }}>Explore the demo <span className="tag tag-demo" style={{ marginLeft: 6 }}>Sample data</span></div>
          {personas.map((p) => (
            <button key={p.key} role="menuitemradio" aria-checked={kind === 'demo' && user.name === p.name} className="menu-item" onClick={() => choose(p.key)}>
              <span className="avatar avatar-demo" aria-hidden="true">{initials(p.name)}</span>
              <span><span style={{ display: 'block', color: 'var(--text-primary)' }}>{p.name}</span><span className="body-sm quiet">{p.role}</span></span>
            </button>
          ))}
          {kind === 'demo' && (
            <button role="menuitem" className="menu-item" onClick={() => choose('guest')}>Leave the demo</button>
          )}
          <p className="body-sm quiet" style={{ padding: '8px 12px', maxWidth: 280 }}>{kind === 'account' ? 'Choosing a demo person signs you out first.' : 'Demo people let one device play both owner and finder.'}</p>
        </div>
      )}
    </div>
  );
}

function ReportMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useClickOutside(ref, () => setOpen(false), open);
  return (
    <div ref={ref} style={{ position: 'relative' }} className="hide-mobile">
      <button className="btn btn-primary" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Plus size={18} aria-hidden="true" /> Report
      </button>
      {open && (
        <div className="popover menu" role="menu">
          <button role="menuitem" className="menu-item" onClick={() => { setOpen(false); navigate('/report/lost'); }}><span className="tag tag-lost">Lost</span> I lost something</button>
          <button role="menuitem" className="menu-item" onClick={() => { setOpen(false); navigate('/report/found'); }}><span className="tag tag-found">Found</span> I found something</button>
        </div>
      )}
    </div>
  );
}

function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div key={t.id} className="toast" role={t.kind === 'error' ? 'alert' : 'status'}>
          {t.kind === 'success' ? <CheckCircle2 size={18} color="var(--success)" aria-hidden="true" /> : t.kind === 'error' ? <AlertCircle size={18} color="var(--danger)" aria-hidden="true" /> : <Info size={18} color="var(--info)" aria-hidden="true" />}
          <div style={{ flex: 1 }}>{t.message}</div>
          <button className="icon-btn" style={{ width: 24, height: 24 }} aria-label="Dismiss" onClick={() => dismissToast(t.id)}><X size={14} aria-hidden="true" /></button>
        </div>
      ))}
    </div>
  );
}

export function Layout() {
  const { unread, waking, reduceMotion, setReduceMotion, ready, bootError, retryBoot } = useApp();
  const location = useLocation();
  const [routeAnnouncement, setRouteAnnouncement] = useState('');
  useEffect(() => {
    window.scrollTo({ top: 0 });
    const main = document.getElementById('main');
    main?.focus({ preventScroll: true });
    // Give each route a descriptive title and announce it to screen readers once its heading renders.
    const timer = window.setTimeout(() => {
      const heading = main?.querySelector('h1')?.textContent?.trim();
      document.title = heading ? `${heading} · TRACE` : 'TRACE · Lost and found';
      if (heading) setRouteAnnouncement(heading);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="route-announcer">{routeAnnouncement}</p>
      <header className="topbar">
        <div className="container">
          <Link to="/" className="brand" aria-label="TRACE home"><LogoMark /><span className="brand-word">TRACE</span></Link>
          <nav className="nav-links" aria-label="Main">
            <NavLink to="/discover">Discover</NavLink>
            <NavLink to="/inbox">Match Inbox</NavLink>
            <NavLink to="/my-reports">My Reports</NavLink>
          </nav>
          <div className="topbar-actions">
            <Link to="/discover" className="icon-btn show-mobile" aria-label="Search items"><Search size={20} aria-hidden="true" /></Link>
            <Bellpopover />
            <AccountMenu />
            <ReportMenu />
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
        {!ready ? (
          <div className="container page" style={{ display: 'grid', placeItems: 'center' }}><Spinner label="Starting TRACE" /></div>
        ) : bootError ? (
          <div className="container page narrow">
            <div className="card card-pad stack" role="alert">
              <h1 className="h2">TRACE is waking up</h1>
              <p className="muted">{bootError} The free server can take up to a minute to start after a quiet period.</p>
              <button className="btn btn-primary" onClick={retryBoot}>Try again</button>
            </div>
          </div>
        ) : (
          <Outlet />
        )}
      </main>

      <footer className="footer">
        <div className="container spread">
          <div className="row" style={{ gap: 10 }}><LogoMark size={20} /><span>Every lost item has a way home.</span></div>
          <div className="row" style={{ gap: 20 }}>
            <span>Sample reports are fictional and marked “Sample”.</span>
            <button className="switch" role="switch" aria-checked={reduceMotion} onClick={() => setReduceMotion(!reduceMotion)}>
              <span className="track" aria-hidden="true" /> Reduce motion
            </button>
          </div>
        </div>
      </footer>

      <nav className="tabbar" aria-label="Main">
        <NavLink to="/discover"><Compass size={22} aria-hidden="true" />Discover</NavLink>
        <NavLink to="/report"><Plus size={22} aria-hidden="true" />Report</NavLink>
        <NavLink to="/inbox"><Inbox size={22} aria-hidden="true" />Inbox{unread > 0 && <span className="count-dot tab-badge" aria-label={`${unread} unread`}>{unread}</span>}</NavLink>
        <NavLink to="/my-reports"><FolderOpen size={22} aria-hidden="true" />My Reports</NavLink>
      </nav>

      <HelpChat />
      <Toasts />
      {waking && (
        <div className="waking toast" role="status">
          <Spinner /> <span>Waking up the TRACE server. This can take up to a minute the first time.</span>
        </div>
      )}
    </>
  );
}
