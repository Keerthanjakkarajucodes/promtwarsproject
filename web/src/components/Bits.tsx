import { AlertCircle, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { imageUrl } from '../lib/api';
import { CATEGORY_LABEL, STATUS_LABEL } from '../lib/format';
import type { Report, ReportStatus, ReportType } from '../lib/types';
import { ItemArt } from './ItemArt';

export const TypeTag = ({ type }: { type: ReportType }) => <span className={`tag tag-${type}`}>{type === 'lost' ? 'Lost' : 'Found'}</span>;
export const DemoTag = () => <span className="tag tag-demo" title="Fictional sample data for the demo">Sample</span>;
export const StatusPill = ({ status }: { status: ReportStatus }) => <span className={`pill pill-${status}`}>{STATUS_LABEL[status]}</span>;

export function ReportImage({ report, alt = true }: { report: Report; alt?: boolean }) {
  const src = imageUrl(report.imageId);
  const label = `${report.type === 'lost' ? 'Lost' : 'Found'} ${CATEGORY_LABEL[report.category].toLowerCase()}: ${report.title}`;
  if (src) return <img src={src} alt={alt ? label : ''} loading="lazy" decoding="async" />;
  return <ItemArt category={report.category} type={report.type} label={alt ? `${label} (no photo)` : undefined} />;
}

export function EmptyState({ icon, title, children, action, headingLevel = 2 }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div className="empty card">
      {icon}
      <Heading className="h3">{title}</Heading>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="banner banner-danger" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <div style={{ flex: 1 }}>{message}</div>
      {onRetry && <button className="btn btn-sm btn-secondary" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function InfoBanner({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'violet' | 'warn' }) {
  return (
    <div className={`banner banner-${tone}`}>
      <Info size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function SkeletonCards({ count = 6 }: { count?: number }) {
  return (
    <div className="grid-cards" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card" style={{ overflow: 'hidden' }}>
          <div className="skeleton" style={{ aspectRatio: '4 / 3', borderRadius: 0 }} />
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <div className="skeleton" style={{ height: 18, width: '70%' }} />
            <div className="skeleton" style={{ height: 14, width: '45%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return <span className="spinner" role={label ? 'status' : undefined} aria-label={label} />;
}
