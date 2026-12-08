import { PLACE_TYPE_LABEL } from '../lib/place';
import { ArrowRight, Eye, FileSearch, Handshake, Lock, PlayCircle, ShieldCheck, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeroVisual } from '../components/HeroVisual';
import { ItemCard } from '../components/ItemCard';
import { SkeletonCards } from '../components/Bits';
import { api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { useAsync } from '../lib/useAsync';

export function Landing() {
  const { switchPersona, toast, meta } = useApp();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const recent = useAsync(() => api.reports({ type: 'found' }), []);

  const tryDemo = async () => {
    setStarting(true);
    try {
      await switchPersona('aanya');
      navigate('/inbox?demo=1');
    } catch {
      toast('Could not start the demo. Please try again.', 'error');
    } finally {
      setStarting(false);
    }
  };

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="label accent">Lost &amp; found for campuses, public spaces and events</span>
            <h1 className="display-xl">Every lost item has a <span className="serif-italic accent">way home.</span></h1>
            <p className="body-lg lead-copy">Report what you lost or found. TRACE’s agents compare photos, descriptions, times and places, show you the evidence, and help the real owner prove it privately.</p>
            <div className="hero-ctas">
              <Link to="/report/lost" className="btn btn-primary btn-lg">I lost something</Link>
              <Link to="/report/found" className="btn btn-secondary btn-lg">I found something</Link>
            </div>
            <div className="row" style={{ marginTop: 20, gap: 20 }}>
              <button className="btn btn-ghost" onClick={tryDemo} disabled={starting}><PlayCircle size={18} aria-hidden="true" />{starting ? 'Starting demo…' : 'Try the demo'}</button>
              <Link to="/discover" className="row" style={{ gap: 6 }}>Browse found items <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
          <HeroVisual />
        </div>
      </section>

      <section className="section" aria-labelledby="how">
        <div className="container">
          <div className="section-head">
            <span className="label accent">How it works</span>
            <h2 id="how" className="display-l">Three steps. People stay in charge.</h2>
          </div>
          <ol className="steps-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {[
              { n: '01', icon: <FileSearch size={22} aria-hidden="true" />, t: 'Report it', d: 'Add a photo, what it looks like, roughly when and where. The Intake agent reads the details for you.' },
              { n: '02', icon: <Eye size={22} aria-hidden="true" />, t: 'TRACE investigates', d: 'The Matcher filters by category, time and place, then compares photos and descriptions. Every lead shows its evidence.' },
              { n: '03', icon: <Handshake size={22} aria-hidden="true" />, t: 'Verify and recover', d: 'The owner answers private questions and the finder decides. You both agree a safe handover point, the owner shows a one-time code, and the item is marked recovered.' },
            ].map((s) => (
              <li key={s.n} className="card step-card">
                <span className="num">{s.n}</span>
                <div className="ic">{s.icon}</div>
                <h3 className="h3">{s.t}</h3>
                <p className="muted">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="where">
        <div className="container">
          <div className="section-head">
            <span className="label accent">Works where people lose things</span>
            <h2 id="where" className="display-l">Campuses, public spaces and events.</h2>
          </div>
          <ul className="places-grid">
            {(meta?.places ?? []).map((p) => {
              const desk = p.handoffPoints.find((h) => h.kind === 'desk' && h.staffed);
              return (
                <li key={p.id} className="card card-pad place-card">
                  <span className="label quiet">{PLACE_TYPE_LABEL[p.type]}{p.dates ? ` · ${p.dates}` : ''}</span>
                  <h3 className="h3">{p.name.replace(/ \(demo[^)]*\)/, '')}</h3>
                  <p className="body-sm muted">{p.areas.length} areas · {desk ? `handover at ${desk.name.replace(/ \(.*\)/, '')}` : 'no staffed desk, so busy public meeting points only'}</p>
                  <Link to={`/discover?place=${p.id}`} className="row body-sm" style={{ gap: 6 }}>Browse reports <ArrowRight size={14} aria-hidden="true" /></Link>
                </li>
              );
            })}
          </ul>
          <p className="body-sm quiet" style={{ marginTop: 16 }}>These demo places are fictional. Each place sets its own areas and trusted handover points.</p>
        </div>
      </section>

      <section className="section" aria-labelledby="trust">
        <div className="container">
          <div className="section-head">
            <span className="label accent">Why you can trust it</span>
            <h2 id="trust" className="display-l">Evidence you can read. Details only the owner knows.</h2>
          </div>
          <div className="trust">
            <div><h3 className="h3"><Eye size={20} aria-hidden="true" />Explained, not just scored</h3><p className="muted">Each lead lists what agrees, what conflicts and what’s uncertain across photo, description, time and place.</p></div>
            <div><h3 className="h3"><Lock size={20} aria-hidden="true" />Private by default</h3><p className="muted">Exact spots and verification answers never appear publicly. TRACE never asks for passwords, PINs, OTPs or ID numbers.</p></div>
            <div><h3 className="h3"><UserCheck size={20} aria-hidden="true" />AI suggests, people decide</h3><p className="muted">AI can’t prove ownership. The finder approves every claim, and a case is recovered only when both people confirm.</p></div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="board">
        <div className="container">
          <div className="spread section-head" style={{ maxWidth: 'none' }}>
            <div>
              <span className="label accent">Recently found</span>
              <h2 id="board" className="h1" style={{ marginTop: 12 }}>Maybe one of these is yours</h2>
            </div>
            <Link to="/discover?type=found" className="btn btn-secondary">See all found items</Link>
          </div>
          {recent.loading ? <SkeletonCards count={4} /> : (
            <div className="grid-cards">{(recent.data?.reports ?? []).slice(0, 4).map((r) => <ItemCard key={r.id} report={r} />)}</div>
          )}
          <p className="body-sm quiet" style={{ marginTop: 16, display: 'flex', gap: 6, alignItems: 'center' }}><ShieldCheck size={14} aria-hidden="true" />Items marked “Sample” are fictional demo reports.</p>
        </div>
      </section>
    </>
  );
}
