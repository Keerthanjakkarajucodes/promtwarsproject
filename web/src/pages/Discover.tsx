import { SearchX, SlidersHorizontal, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ErrorState, EmptyState, SkeletonCards } from '../components/Bits';
import { ItemCard } from '../components/ItemCard';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { CATEGORY_LABEL } from '../lib/format';
import { useAsync } from '../lib/useAsync';

const DAYS = [{ v: '', l: 'Any time' }, { v: '1', l: 'Today' }, { v: '7', l: 'Last 7 days' }, { v: '30', l: 'Last 30 days' }];
const TYPES = [{ v: '', l: 'All' }, { v: 'lost', l: 'Lost' }, { v: 'found', l: 'Found' }];

function Filters({ params, set }: { params: URLSearchParams; set: (k: string, v: string) => void }) {
  const { meta } = useApp();
  const radio = (name: string, options: { v: string; l: string }[]) => (
    <div className="radio-list" role="radiogroup" aria-labelledby={`f-${name}`}>
      {options.map((o) => (
        <label key={o.v || 'all'}>
          <input type="radio" name={name} value={o.v} checked={(params.get(name) ?? '') === o.v} onChange={() => set(name, o.v)} />
          {o.l}
        </label>
      ))}
    </div>
  );
  return (
    <>
      <div className="filter-group"><h2 id="f-type" className="label quiet">Type</h2>{radio('type', TYPES)}</div>
      <div className="filter-group">
        <label htmlFor="f-category" className="label quiet" style={{ display: 'block', marginBottom: 8 }}>Category</label>
        <select id="f-category" className="select" value={params.get('category') ?? ''} onChange={(e) => set('category', e.target.value)}>
          <option value="">All categories</option>
          {meta?.categories.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>
      </div>
      <div className="filter-group">
        <label htmlFor="f-place" className="label quiet" style={{ display: 'block', marginBottom: 8 }}>Place or event</label>
        <select id="f-place" className="select" value={params.get('place') ?? ''} onChange={(e) => set('place', e.target.value)}>
          <option value="">All places</option>
          {meta?.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div className="filter-group">
        <label htmlFor="f-zone" className="label quiet" style={{ display: 'block', marginBottom: 8 }}>Area</label>
        <select id="f-zone" className="select" value={params.get('zone') ?? ''} disabled={!params.get('place')} onChange={(e) => set('zone', e.target.value)}>
          <option value="">{params.get('place') ? 'Whole place' : 'Choose a place first'}</option>
          {meta?.places.find((p) => p.id === params.get('place'))?.areas.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
      </div>
      <div className="filter-group"><h2 id="f-days" className="label quiet">Reported</h2>{radio('days', DAYS)}</div>
    </>
  );
}

export function Discover() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [sheet, setSheet] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const key = params.toString();
  const { data, error, loading, reload } = useAsync(() => api.reports(Object.fromEntries(params.entries())), [key]);

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k === 'place') next.delete('zone'); // areas belong to a place
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') ?? '') !== q) set('q', q.trim());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeCount = ['type', 'category', 'place', 'zone', 'days'].filter((k) => params.get(k)).length;
  const reports = data?.reports ?? [];

  return (
    <div className="container page">
      <div className="page-head spread">
        <div>
          <h1 className="h1">Discover</h1>
          <p className="muted" aria-live="polite">{loading ? 'Searching…' : `${reports.length} report${reports.length === 1 ? '' : 's'}`}{params.get('q') ? ` for “${params.get('q')}”` : ''}</p>
        </div>
      </div>
      <form role="search" className="search-wrap" style={{ marginBottom: 24 }} onSubmit={(e) => e.preventDefault()}>
        <Search size={20} aria-hidden="true" />
        <label htmlFor="search" className="sr-only">Search lost and found reports</label>
        <input id="search" ref={searchRef} className="input input-search" placeholder="Search by item, colour or brand, e.g. “green airpods”" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        <span className="kbd hide-mobile" aria-hidden="true">/</span>
      </form>
      <div className="row show-mobile" style={{ marginBottom: 16 }}>
        <button className="btn btn-secondary btn-sm" onClick={() => setSheet(true)} aria-haspopup="dialog"><SlidersHorizontal size={16} aria-hidden="true" />Filters{activeCount ? ` · ${activeCount}` : ''}</button>
        {activeCount > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setParams(q ? { q } : {}, { replace: true })}>Clear</button>}
      </div>

      <div className="discover">
        <aside className="filters-rail" aria-label="Filters">
          <Filters params={params} set={set} />
          {activeCount > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setParams(q ? { q } : {}, { replace: true })}>Clear filters</button>}
        </aside>
        <section aria-label="Results">
          {error ? <ErrorState message={error.message} onRetry={reload} />
            : loading ? <SkeletonCards />
            : reports.length === 0 ? (
              <EmptyState icon={<SearchX size={48} aria-hidden="true" />} title="Nothing matches yet"
                action={<div className="row" style={{ justifyContent: 'center' }}>{(activeCount > 0 || q) && <button className="btn btn-secondary" onClick={() => { setQ(''); setParams({}, { replace: true }); }}>Clear search</button>}</div>}>
                Try fewer words or a wider time range. If you lost something, report it and TRACE will keep looking for you.
              </EmptyState>
            ) : <div className="grid-cards compact">{reports.map((r) => <ItemCard key={r.id} report={r} />)}</div>}
        </section>
      </div>

      {sheet && (
        <>
          <div className="sheet-backdrop" onClick={() => setSheet(false)} aria-hidden="true" />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Filters">
            <div className="spread" style={{ marginBottom: 16 }}>
              <h2 className="h3">Filters</h2>
              <button className="icon-btn" aria-label="Close filters" onClick={() => setSheet(false)} autoFocus><X size={20} aria-hidden="true" /></button>
            </div>
            <div style={{ display: 'grid', gap: 24 }}><Filters params={params} set={set} /></div>
            <button className="btn btn-primary btn-lg btn-block" style={{ marginTop: 24 }} onClick={() => setSheet(false)}>Show {reports.length} result{reports.length === 1 ? '' : 's'}</button>
          </div>
        </>
      )}
    </div>
  );
}
