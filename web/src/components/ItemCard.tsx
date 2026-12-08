import { Clock, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CATEGORY_LABEL, timeAgo } from '../lib/format';
import { useApp } from '../lib/app-context';
import { placeOfReport } from '../lib/place';
import type { Report } from '../lib/types';
import { DemoTag, ReportImage, StatusPill, TypeTag } from './Bits';

export function ItemCard({ report }: { report: Report }) {
  const { meta } = useApp();
  const zone = meta?.zones.find((z) => z.id === report.zoneId)?.name ?? 'Area';
  const place = placeOfReport(meta, report);
  const chips = [report.attributes.colour, report.attributes.brand ?? CATEGORY_LABEL[report.category]].filter(Boolean).slice(0, 2) as string[];
  return (
    <Link to={`/items/${report.id}`} className="card item-card" style={{ viewTransitionName: `item-${report.id}` }}>
      <div className="media">
        <ReportImage report={report} alt={false} />
        <TypeTag type={report.type} />
        <StatusPill status={report.status} />
      </div>
      <div className="body">
        <div className="row" style={{ gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
          <h2 className="title" style={{ minWidth: 0 }}>{report.title}</h2>
          {report.demo && <DemoTag />}
        </div>
        <div className="row chips-row" style={{ gap: 6 }}>
          {chips.map((c) => <span key={c} className="chip" style={{ textTransform: 'capitalize' }}>{c}</span>)}
        </div>
        <div className="meta" style={{ marginTop: 'auto' }}>
          <span title={place?.name}><MapPin size={14} aria-hidden="true" />{zone}{place && place.type !== 'campus' ? ` · ${place.type === 'event' ? 'Event' : 'Public space'}` : ''}</span>
          <span><Clock size={14} aria-hidden="true" />{timeAgo(report.createdAt)}</span>
        </div>
      </div>
    </Link>
  );
}
