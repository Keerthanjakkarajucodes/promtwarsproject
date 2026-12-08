import { FolderOpen } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonCards } from '../components/Bits';
import { ItemCard } from '../components/ItemCard';
import { NotificationList } from '../components/Layout';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useAsync } from '../lib/useAsync';

export function MyReports() {
  const { user } = useApp();
  const [tab, setTab] = useState<'active' | 'done'>('active');
  const { data, error, loading, reload } = useAsync(() => api.myReports(), [user?.id]);
  const reports = data?.reports ?? [];
  const active = reports.filter((r) => r.status !== 'recovered' && r.status !== 'closed');
  const done = reports.filter((r) => r.status === 'recovered' || r.status === 'closed');
  const list = tab === 'active' ? active : done;
  return (
    <div className="container page">
      <div className="page-head spread">
        <div><h1 className="h1">My Reports</h1><p className="muted">Everything you reported{user ? ` as ${user.name}` : ''}, with its current status.</p></div>
        <Link to="/report" className="btn btn-primary">New report</Link>
      </div>
      <div className="tabs" role="tablist" aria-label="Report status">
        <button role="tab" aria-selected={tab === 'active'} onClick={() => setTab('active')}>Active <span className="quiet">{active.length}</span></button>
        <button role="tab" aria-selected={tab === 'done'} onClick={() => setTab('done')}>Recovered &amp; closed <span className="quiet">{done.length}</span></button>
      </div>
      {error ? <ErrorState message={error.message} onRetry={reload} />
        : loading ? <SkeletonCards count={3} />
        : list.length === 0 ? (
          <EmptyState icon={<FolderOpen size={48} aria-hidden="true" />} title={tab === 'active' ? 'No active reports' : 'Nothing finished yet'} action={tab === 'active' ? <Link to="/report" className="btn btn-primary">Report an item</Link> : undefined}>
            {tab === 'active' ? 'Lost or found something? Reports you file appear here with their status and leads.' : 'Recovered and closed reports will appear here.'}
          </EmptyState>
        ) : <div className="grid-cards compact">{list.map((r) => <ItemCard key={r.id} report={r} />)}</div>}
    </div>
  );
}

export function NotificationsPage() {
  const { user, refreshUnread } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.notifications(), [user?.id]);
  const markAll = async () => {
    await api.markRead().catch(() => undefined);
    reload();
    refreshUnread();
  };
  const items = data?.notifications ?? [];
  return (
    <div className="container page" style={{ maxWidth: 720 }}>
      <div className="page-head spread">
        <h1 className="h1">Notifications</h1>
        {items.some((n) => !n.read) && <button className="btn btn-secondary btn-sm" onClick={markAll}>Mark all as read</button>}
      </div>
      {error ? <ErrorState message={error.message} onRetry={reload} />
        : loading ? <div className="skeleton" style={{ height: 200 }} />
        : items.length === 0 ? <EmptyState icon={<FolderOpen size={48} aria-hidden="true" />} title="All quiet">TRACE will notify you about new leads, claims and handovers.</EmptyState>
        : <div className="card" style={{ padding: 8 }}><NotificationList items={items} /></div>}
    </div>
  );
}
