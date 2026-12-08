import { SignInGate } from '../components/SignInGate';
import { AlertCircle, Camera, Check, Lock, Sparkles, X, Loader2 } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ItemArt } from '../components/ItemArt';
import { Spinner } from '../components/Bits';
import { api, ApiError, type ImagePayload } from '../lib/api';
import { useApp } from '../lib/app-context';
import { CATEGORY_LABEL, toLocalInput } from '../lib/format';
import { compressImage, validateImageFile } from '../lib/image';
import { PLACE_TYPE_LABEL, usePlaceChoice } from '../lib/place';
import type { Attributes, Category, ReportType } from '../lib/types';
import { NotFound } from './Misc';

type Errors = Partial<Record<string, string>>;
interface Draft {
  category: Category | '';
  title: string;
  description: string;
  timeFrom: string;
  timeTo: string;
  unsure: boolean;
  placeId: string;
  zoneId: string;
  heldAt: string;
  exactLocation: string;
  privateAnswers: Record<string, string>;
}

const STEPS = ['What', 'When & where', 'Review'];

function emptyDraft(): Draft {
  const now = new Date();
  const before = new Date(now.getTime() - 2 * 3_600_000);
  return { category: '', title: '', description: '', timeFrom: toLocalInput(before), timeTo: toLocalInput(now), unsure: false, placeId: localStorage.getItem('trace.place') ?? '', zoneId: '', heldAt: '', exactLocation: '', privateAnswers: {} };
}

function Field({ id, label, helper, error, children, optional }: { id: string; label: string; helper?: string; error?: string; children: React.ReactNode; optional?: boolean }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional && <span className="quiet" style={{ fontWeight: 400 }}> (optional)</span>}</label>
      {children}
      {error ? <span className="error" id={`${id}-err`}><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{error}</span> : helper && <span className="helper" id={`${id}-help`}>{helper}</span>}
    </div>
  );
}

export function ReportForm() {
  const { type } = useParams<{ type: ReportType }>();
  if (type !== 'lost' && type !== 'found') return <NotFound />;
  return <SignInGate action={type === 'lost' ? 'report a lost item' : 'report a found item'}><ReportFormInner key={type} type={type} /></SignInGate>;
}

function ReportFormInner({ type }: { type: ReportType }) {
  const { meta, toast, refreshUnread } = useApp();
  const navigate = useNavigate();
  const draftKey = `trace.draft.${type}`;
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => {
    try { return { ...emptyDraft(), ...JSON.parse(sessionStorage.getItem(draftKey) ?? '{}') }; } catch { return emptyDraft(); }
  });
  const [errors, setErrors] = useState<Errors>({});
  const [image, setImage] = useState<{ payload: ImagePayload; previewUrl: string } | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [attrs, setAttrs] = useState<Attributes | null>(null);
  const [attrSource, setAttrSource] = useState<'ai' | 'rules' | null>(null);
  const [intakeBusy, setIntakeBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const isFound = type === 'found';
  const [params] = useSearchParams();
  const fromId = isFound ? params.get('from') : null;
  const [prefilledFrom, setPrefilledFrom] = useState<string | null>(null);

  // "I found this" on a lost report: prefill only the category, item name and area (fields still empty).
  // The finder still describes what they actually see and adds their own photo and private details.
  useEffect(() => {
    if (!fromId) return;
    let cancelled = false;
    api.report(fromId).then(({ report }) => {
      if (cancelled || report.type !== 'lost') return;
      setDraft((d) => ({ ...d, category: d.category || report.category, title: d.title || report.title, placeId: report.placeId ?? meta?.zones.find((z) => z.id === report.zoneId)?.placeId ?? d.placeId, zoneId: d.zoneId || report.zoneId }));
      setPrefilledFrom(report.code);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [fromId, meta]);

  useEffect(() => { sessionStorage.setItem(draftKey, JSON.stringify(draft)); }, [draft, draftKey]);
  useEffect(() => {
    document.body.classList.add('has-sticky');
    return () => document.body.classList.remove('has-sticky');
  }, []);
  useEffect(() => { headingRef.current?.focus(); }, [step]);

  const [, setPlaceChoice] = usePlaceChoice();
  const place = meta?.places.find((p) => p.id === draft.placeId);
  const questions = useMemo(() => (draft.category && meta ? meta.questions[draft.category] : []), [draft.category, meta]);
  const up = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function onFile(file: File | undefined) {
    if (!file) return;
    const err = validateImageFile(file);
    if (err) { setErrors((e) => ({ ...e, image: err })); return; }
    setImageBusy(true);
    try {
      setImage(await compressImage(file));
      setErrors((e) => ({ ...e, image: undefined }));
      setAttrs(null);
    } catch {
      setErrors((e) => ({ ...e, image: 'Could not read that photo. Try another one.' }));
    } finally {
      setImageBusy(false);
    }
  }

  function validate(s: number): Errors {
    const e: Errors = {};
    if (s === 0) {
      if (isFound && !image) e.image = 'Add a photo so the owner can recognise it.';
      if (!draft.category) e.category = 'Choose a category.';
      if (draft.title.trim().length < 3) e.title = 'Give it a short name (at least 3 characters).';
      if (draft.description.trim().length < 10) e.description = 'Describe it in a sentence or two (at least 10 characters).';
    }
    if (s === 1) {
      if (!draft.placeId) e.placeId = 'Choose the place or event first.';
      if (!draft.zoneId) e.zoneId = 'Choose the closest area.';
      if (!draft.unsure) {
        if (!draft.timeFrom) e.timeFrom = 'Add a start time.';
        if (!draft.timeTo) e.timeTo = 'Add an end time.';
        if (draft.timeFrom && draft.timeTo && new Date(draft.timeTo) < new Date(draft.timeFrom)) e.timeTo = 'End time must be after the start time.';
        if (draft.timeFrom && new Date(draft.timeFrom).getTime() > Date.now() + 5 * 60_000) e.timeFrom = 'This time is in the future.';
      }
      if (isFound) {
        const filled = questions.filter((q) => (draft.privateAnswers[q.id] ?? '').trim()).length;
        if (filled < 2) e.privateAnswers = 'Answer at least two private questions. Only TRACE’s Verifier sees them.';
        if (Object.values(draft.privateAnswers).some((a) => /\b(pass(word|code)|otp|pin|unlock)\b|\b\d{8,}\b/i.test(a))) e.privateAnswers = 'Please don’t include passwords, PINs, OTPs or long ID numbers.';
      }
    }
    return e;
  }

  async function runIntake() {
    if (!draft.category) return;
    setIntakeBusy(true);
    try {
      const r = await api.intake({ category: draft.category, title: draft.title, description: draft.description, image: image?.payload });
      setAttrs(r.attributes);
      setAttrSource(r.source);
    } catch {
      setAttrs({ marks: [] });
      setAttrSource('rules');
    } finally {
      setIntakeBusy(false);
    }
  }

  function next() {
    const e = validate(step);
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    if (step === 1 && !attrs) runIntake();
    setStep((s) => Math.min(2, s + 1));
  }

  function times() {
    if (draft.unsure) {
      const d = new Date(draft.timeTo || Date.now());
      const start = new Date(d); start.setHours(0, 0, 0, 0);
      const end = new Date(Math.min(Date.now(), new Date(d).setHours(23, 59, 0, 0)));
      return { timeFrom: start.toISOString(), timeTo: end.toISOString() };
    }
    return { timeFrom: new Date(draft.timeFrom).toISOString(), timeTo: new Date(draft.timeTo).toISOString() };
  }

  async function submit(force = false) {
    setSubmitting(true);
    setSubmitError(null);
    setDuplicateId(null);
    try {
      const cleanAttrs = attrs ? { ...attrs, marks: (attrs.marks ?? []).filter(Boolean) } : undefined;
      const res = await api.createReport({
        type, category: draft.category, title: draft.title.trim(), description: draft.description.trim(), placeId: draft.placeId, zoneId: draft.zoneId, heldAt: isFound && draft.heldAt ? draft.heldAt : undefined,
        exactLocation: draft.exactLocation.trim() || undefined, ...times(), image: image?.payload,
        privateAnswers: isFound ? Object.fromEntries(Object.entries(draft.privateAnswers).filter(([, v]) => v.trim())) : undefined,
        attributes: cleanAttrs && Object.values(cleanAttrs).some((v) => (Array.isArray(v) ? v.length : v)) ? Object.fromEntries(Object.entries(cleanAttrs).filter(([, v]) => v !== undefined && v !== '')) : undefined,
      }, force);
      sessionStorage.removeItem(draftKey);
      refreshUnread();
      toast(res.matches.length ? `Report filed. TRACE found ${res.matches.length} possible lead${res.matches.length > 1 ? 's' : ''}.` : 'Report filed. TRACE will keep looking.', 'success');
      navigate(`/items/${res.report.id}`, { state: { justFiled: true } });
    } catch (err) {
      if (err instanceof ApiError && err.code.startsWith('duplicate:')) setDuplicateId(err.code.split(':')[1]);
      else setSubmitError(err instanceof Error ? err.message : 'Could not file the report.');
    } finally {
      setSubmitting(false);
    }
  }

  const errorList = Object.entries(errors).filter(([, v]) => v) as [string, string][];
  const zoneName = meta?.zones.find((z) => z.id === draft.zoneId)?.name;
  const describedBy = (id: string) => (errors[id] ? `${uid}-${id}-err` : undefined);

  if (submitting) {
    return (
      <div className="container page narrow">
        <div className="card card-pad card-pad-lg" role="status" aria-live="polite">
          <span className="label accent">Case in progress</span>
          <h1 className="h2" style={{ marginTop: 8 }}>TRACE is investigating</h1>
          <p className="muted" style={{ marginTop: 8 }}>This usually takes a few seconds.</p>
          <div className="agent-steps">
            <div className="agent-step" data-state="done"><span className="ic"><Check size={16} aria-hidden="true" /></span>Intake agent read your report</div>
            <div className="agent-step" data-state="active"><span className="ic"><Loader2 size={16} className="spin-ic" aria-hidden="true" style={{ animation: 'spin 900ms linear infinite' }} /></span>Matcher agent is comparing {isFound ? 'lost' : 'found'} reports by category, time and place</div>
            <div className="agent-step" data-state="todo"><span className="ic" />Coordinator will notify the right person</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-head">
        <span className={`tag tag-${type}`}>{isFound ? 'Found' : 'Lost'}</span>
        <h1 className="h1" style={{ marginTop: 12 }}>{isFound ? 'Report something you found' : 'Report something you lost'}</h1>
        <p className="muted">{isFound ? 'Thank you for helping. A clear photo and two private details let the real owner prove it’s theirs.' : 'The more specific you are, the better TRACE can match it.'}</p>
      </div>

      <div className="split">
        <div>
          <ol className="stepper" aria-label="Progress">
            {STEPS.map((s, i) => <li key={s} data-state={i < step ? 'done' : i === step ? 'current' : 'todo'} aria-current={i === step ? 'step' : undefined}>{`${i + 1}. ${s}`}</li>)}
          </ol>
          <form className="card card-pad card-pad-lg form-grid" noValidate onSubmit={(e) => { e.preventDefault(); if (step < 2) next(); else submit(); }}>
            <h2 className="h2" tabIndex={-1} ref={headingRef} style={{ outline: 'none' }}>{STEPS[step]}</h2>
            {prefilledFrom && step === 0 && (
              <div className="banner banner-violet" role="status"><Sparkles size={18} aria-hidden="true" /><div>Category, name and area are filled in from lost report {prefilledFrom}. Describe what you actually see and add your own photo. TRACE will check whether it matches.</div></div>
            )}
            {errorList.length > 0 && (
              <div className="error-summary" role="alert" tabIndex={-1} ref={summaryRef}>
                <strong>Please fix {errorList.length === 1 ? 'this' : `these ${errorList.length}`} before continuing:</strong>
                <ul>{errorList.map(([k, v]) => <li key={k}>{v}</li>)}</ul>
              </div>
            )}

            {step === 0 && (
              <>
                <div className="field">
                  <span className="field-label" id={`${uid}-photo-l`}>Photo{!isFound && <span className="quiet" style={{ fontWeight: 400 }}> (optional, but helps a lot)</span>}</span>
                  <div className={`dropzone ${drag ? 'drag' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}>
                    {image ? <img src={image.previewUrl} alt="Selected photo preview" /> : (
                      <div style={{ display: 'grid', justifyItems: 'center', gap: 8, padding: 16 }}>
                        {imageBusy ? <Spinner label="Preparing photo" /> : <Camera size={28} aria-hidden="true" color="var(--violet-300)" />}
                        <span style={{ fontWeight: 600 }}>{imageBusy ? 'Preparing photo…' : 'Add a photo'}</span>
                        <span className="body-sm quiet">Drag it here, or tap to take or choose one. JPEG, PNG or WebP.</span>
                      </div>
                    )}
                    <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-labelledby={`${uid}-photo-l`} aria-describedby={errors.image ? `${uid}-image-err` : undefined} aria-invalid={Boolean(errors.image)} onChange={(e) => onFile(e.target.files?.[0])} />
                  </div>
                  {image && <div className="row"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setImage(null)}><X size={14} aria-hidden="true" />Remove photo</button><span className="body-sm quiet">Location data in the photo is removed before upload.</span></div>}
                  {errors.image && <span className="error" id={`${uid}-image-err`}><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{errors.image}</span>}
                </div>

                <div className="field">
                  <span className="field-label" id={`${uid}-cat-l`}>Category</span>
                  <div className="choice-chips" role="radiogroup" aria-labelledby={`${uid}-cat-l`} aria-describedby={describedBy('category')}>
                    {meta?.categories.map((c) => (
                      <button type="button" key={c} role="radio" aria-checked={draft.category === c} className="choice-chip" onClick={() => { up('category', c); setAttrs(null); }}>{CATEGORY_LABEL[c]}</button>
                    ))}
                  </div>
                  {errors.category && <span className="error" id={`${uid}-category-err`}><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{errors.category}</span>}
                </div>

                <Field id={`${uid}-title`} label="Short name" helper="e.g. “Navy Wildcraft backpack”" error={errors.title}>
                  <input id={`${uid}-title`} aria-required="true" className="input" maxLength={60} value={draft.title} onChange={(e) => up('title', e.target.value)} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? `${uid}-title-err` : `${uid}-title-help`} />
                </Field>
                <Field id={`${uid}-description`} label="Description" helper={`Colour, brand, size, stickers, what was with it. Don’t include phone numbers or ID numbers. ${draft.description.length}/500`} error={errors.description}>
                  <textarea id={`${uid}-description`} aria-required="true" className="textarea" maxLength={500} value={draft.description} onChange={(e) => up('description', e.target.value)} aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? `${uid}-description-err` : `${uid}-description-help`} />
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <div className="two-col">
                  <Field id={`${uid}-timeFrom`} label={isFound ? 'Found between' : 'Last had it'} error={errors.timeFrom}>
                    <input id={`${uid}-timeFrom`} type="datetime-local" className="input" disabled={draft.unsure} value={draft.timeFrom} max={toLocalInput(new Date())} onChange={(e) => up('timeFrom', e.target.value)} aria-invalid={Boolean(errors.timeFrom)} aria-describedby={describedBy('timeFrom')} />
                  </Field>
                  <Field id={`${uid}-timeTo`} label={isFound ? 'and' : 'Noticed it was gone'} error={errors.timeTo}>
                    <input id={`${uid}-timeTo`} type="datetime-local" className="input" value={draft.timeTo} max={toLocalInput(new Date())} onChange={(e) => up('timeTo', e.target.value)} aria-invalid={Boolean(errors.timeTo)} aria-describedby={describedBy('timeTo')} />
                  </Field>
                </div>
                <button type="button" className="switch" role="switch" aria-checked={draft.unsure} onClick={() => up('unsure', !draft.unsure)}><span className="track" aria-hidden="true" />I’m not sure of the time; use the whole day</button>

                <Field id={`${uid}-placeId`} label="Place or event" helper="Where did this happen? TRACE doesn’t guess your location." error={errors.placeId}>
                  <select id={`${uid}-placeId`} aria-required="true" className="select" value={draft.placeId} onChange={(e) => { const v = e.target.value; setDraft((d) => ({ ...d, placeId: v, zoneId: '', heldAt: '' })); setErrors((x) => ({ ...x, placeId: undefined })); if (v) setPlaceChoice(v); }} aria-invalid={Boolean(errors.placeId)} aria-describedby={errors.placeId ? `${uid}-placeId-err` : `${uid}-placeId-help`}>
                    <option value="">Choose a place or event</option>
                    {meta?.places.map((p) => <option key={p.id} value={p.id}>{p.name} · {PLACE_TYPE_LABEL[p.type]}</option>)}
                  </select>
                </Field>
                <Field id={`${uid}-zoneId`} label="Approximate area" helper={place ? `Areas configured for ${place.name}. Shown publicly.` : 'Choose a place first.'} error={errors.zoneId}>
                  <select id={`${uid}-zoneId`} aria-required="true" className="select" value={draft.zoneId} disabled={!place} onChange={(e) => up('zoneId', e.target.value)} aria-invalid={Boolean(errors.zoneId)} aria-describedby={errors.zoneId ? `${uid}-zoneId-err` : `${uid}-zoneId-help`}>
                    <option value="">{place ? 'Choose an area' : 'Choose a place first'}</option>
                    {place?.areas.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                  </select>
                </Field>
                {isFound && place && (
                  <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className="field-label" style={{ marginBottom: 8 }}>Where is the item now?</legend>
                    <div className="radio-cards">
                      <label className="radio-card"><input type="radio" name={`${uid}-held`} checked={!draft.heldAt} onChange={() => up('heldAt', '')} />I’m keeping it safe for now</label>
                      {place.handoffPoints.filter((h) => h.kind === 'desk' && h.staffed).map((h) => (
                        <label key={h.id} className="radio-card"><input type="radio" name={`${uid}-held`} checked={draft.heldAt === h.id} onChange={() => up('heldAt', h.id)} />I handed it to {h.name}</label>
                      ))}
                    </div>
                    {!place.handoffPoints.some((h) => h.kind === 'desk' && h.staffed) && <p className="body-sm quiet" style={{ marginTop: 8 }}>This place has no staffed lost-and-found desk, so keep it safe until a verified owner is approved.</p>}
                  </fieldset>
                )}
                <Field id={`${uid}-exact`} label="Exact spot" optional helper="Private. Only you and the matched person’s handover planning use it, never public.">
                  <input id={`${uid}-exact`} className="input" maxLength={120} placeholder="e.g. 2nd floor reading room, table 12" value={draft.exactLocation} onChange={(e) => up('exactLocation', e.target.value)} aria-describedby={`${uid}-exact-help`} />
                </Field>

                {isFound && (
                  <fieldset className="private-box" style={{ margin: 0 }} aria-describedby={`${uid}-priv-help`}>
                    <legend className="sr-only">Private details for verification</legend>
                    <div className="row" style={{ gap: 8, marginBottom: 4 }}><Lock size={16} color="var(--violet-300)" aria-hidden="true" /><span className="label accent">Private · only used for verification</span></div>
                    <p className="body-sm muted" id={`${uid}-priv-help`} style={{ marginBottom: 16 }}>Answer at least two. The owner will be asked the same questions and TRACE compares the answers. Never shown publicly. Don’t write passwords, PINs or ID numbers.</p>
                    {!draft.category ? <p className="body-sm quiet">Choose a category in step 1 first.</p> : (
                      <div className="form-grid" style={{ gap: 16 }}>
                        {questions.map((q) => (
                          <div className="field" key={q.id}>
                            <label htmlFor={`${uid}-pa-${q.id}`}>{q.prompt}</label>
                            <input id={`${uid}-pa-${q.id}`} className="input" maxLength={200} placeholder={q.hint} value={draft.privateAnswers[q.id] ?? ''} onChange={(e) => up('privateAnswers', { ...draft.privateAnswers, [q.id]: e.target.value })} />
                          </div>
                        ))}
                      </div>
                    )}
                    {errors.privateAnswers && <span className="error" style={{ marginTop: 12 }}><AlertCircle size={14} aria-hidden="true" style={{ marginTop: 2 }} />{errors.privateAnswers}</span>}
                  </fieldset>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <div className="row" style={{ gap: 8 }}><Sparkles size={16} color="var(--violet-300)" aria-hidden="true" /><span className="h3">Details TRACE noticed</span></div>
                  <p className="body-sm muted" style={{ marginTop: 4 }}>{intakeBusy ? 'The Intake agent is reading your photo and description…' : attrSource === 'ai' ? 'Suggested by TRACE’s Intake agent. Check and correct anything before submitting.' : 'AI is unavailable right now, so these come from your text. Add anything missing.'}</p>
                </div>
                {intakeBusy ? (
                  <div className="two-col" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 48 }} />)}</div>
                ) : attrs && (
                  <div className="two-col">
                    {(['colour', 'brand', 'material'] as const).map((k) => (
                      <div className="field" key={k}>
                        <label htmlFor={`${uid}-a-${k}`} style={{ textTransform: 'capitalize' }}>{k}{attrSource === 'ai' && attrs[k] && <span className="chip chip-ai" style={{ height: 20, fontSize: 11, marginLeft: 8 }}><Sparkles size={10} aria-hidden="true" />Suggested</span>}</label>
                        <input id={`${uid}-a-${k}`} className="input" maxLength={40} value={attrs[k] ?? ''} onChange={(e) => setAttrs({ ...attrs, [k]: e.target.value })} />
                      </div>
                    ))}
                    <div className="field">
                      <label htmlFor={`${uid}-a-marks`}>Distinctive marks</label>
                      <input id={`${uid}-a-marks`} className="input" maxLength={200} value={(attrs.marks ?? []).join(', ')} onChange={(e) => setAttrs({ ...attrs, marks: e.target.value.split(',').map((s) => s.trimStart()).slice(0, 5) })} aria-describedby={`${uid}-a-marks-help`} />
                      <span className="helper" id={`${uid}-a-marks-help`}>Separate with commas</span>
                    </div>
                  </div>
                )}
                <dl className="dl">
                  <dt>Category</dt><dd>{draft.category && CATEGORY_LABEL[draft.category]}</dd>
                  <dt>Place</dt><dd>{place?.name}</dd>
                  <dt>Area</dt><dd>{zoneName}</dd>
                  {isFound && <><dt>Item is with</dt><dd>{draft.heldAt ? place?.handoffPoints.find((h) => h.id === draft.heldAt)?.name : 'You, for now'}</dd></>}
                  <dt>When</dt><dd>{draft.unsure ? 'Sometime that day' : `${new Date(draft.timeFrom).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} to ${new Date(draft.timeTo).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`}</dd>
                  {isFound && <><dt>Private details</dt><dd>{Object.values(draft.privateAnswers).filter((v) => v.trim()).length} answered, hidden from everyone</dd></>}
                </dl>
                {duplicateId && (
                  <div className="banner banner-warn" role="alert">
                    <AlertCircle size={18} aria-hidden="true" />
                    <div style={{ flex: 1 }}>
                      This looks like a report you already filed today.
                      <div className="row" style={{ marginTop: 8 }}><Link to={`/items/${duplicateId}`} className="btn btn-secondary btn-sm">View existing</Link><button type="button" className="btn btn-ghost btn-sm" onClick={() => submit(true)}>Submit anyway</button></div>
                    </div>
                  </div>
                )}
                {submitError && <div className="banner banner-danger" role="alert"><AlertCircle size={18} aria-hidden="true" /><div>{submitError} Your answers are saved; try again.</div></div>}
              </>
            )}

            <div className="sticky-actions">
              {step > 0 ? <button type="button" className="btn btn-ghost btn-lg" onClick={() => { setErrors({}); setStep((s) => s - 1); }}>Back</button> : <Link to="/" className="btn btn-ghost btn-lg">Cancel</Link>}
              <button type="submit" className="btn btn-primary btn-lg" disabled={imageBusy || (step === 2 && intakeBusy)}>{step < 2 ? 'Continue' : 'Submit report'}</button>
            </div>
          </form>
        </div>

        <aside className="sticky-side hide-mobile" aria-label="Preview">
          <p className="label quiet" style={{ marginBottom: 12 }}>Public preview</p>
          <div className="card item-card" aria-hidden="true">
            <div className="media">
              {image ? <img src={image.previewUrl} alt="" /> : <ItemArt category={draft.category || 'other'} type={type} />}
              <span className={`tag tag-${type}`}>{isFound ? 'Found' : 'Lost'}</span>
            </div>
            <div className="body">
              <div className="title">{draft.title || 'Your item'}</div>
              <div className="meta">{zoneName ?? 'Area'} · just now</div>
            </div>
          </div>
          <div className="card card-pad" style={{ marginTop: 16 }}>
            <p className="h3" style={{ fontSize: 15 }}>What TRACE does next</p>
            <ol className="body-sm muted" style={{ paddingLeft: 18, margin: '8px 0 0', display: 'grid', gap: 6 }}>
              <li>Intake agent reads your photo and text.</li>
              <li>Matcher filters {isFound ? 'lost' : 'found'} reports by category, time and place, then compares the closest.</li>
              <li>{isFound ? 'If an owner claims it, you review their answers and decide.' : 'You get a notification with the evidence for each lead.'}</li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
