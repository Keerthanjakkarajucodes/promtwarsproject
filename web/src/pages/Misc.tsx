import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/Bits';

export function ReportChooser() {
  return (
    <div className="container page narrow">
      <div className="page-head"><h1 className="h1">What happened?</h1><p className="muted">Pick one. It takes about a minute.</p></div>
      <div style={{ display: 'grid', gap: 16 }}>
        <Link to="/report/lost" className="card card-pad" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="tag tag-lost">Lost</span>
          <h2 className="h3" style={{ marginTop: 12 }}>I lost something</h2>
          <p className="muted body-sm">TRACE will look through found reports and tell you when there’s a lead.</p>
        </Link>
        <Link to="/report/found" className="card card-pad" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="tag tag-found">Found</span>
          <h2 className="h3" style={{ marginTop: 12 }}>I found something</h2>
          <p className="muted body-sm">Add a photo and a few private details so the real owner can prove it’s theirs.</p>
        </Link>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="container page narrow">
      <EmptyState icon={<Compass size={48} aria-hidden="true" />} title="This page wandered off" headingLevel={1} action={<Link to="/" className="btn btn-primary">Back to TRACE</Link>}>
        The link may be old, or the report was closed.
      </EmptyState>
    </div>
  );
}
