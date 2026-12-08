import { compareAgent, gradeAgent, intakeAgent } from './ai/agents.js';
import type { ImagePart } from './ai/gemini.js';
import { prefilter, realmOf } from './domain/prefilter.js';
import { bandFor, descriptionEvidenceRules, placeEvidence, scoreEvidence, timeEvidence } from './domain/scoring.js';
import type {
  AgentEvent, AgentName, Attributes, Category, Match, Notification, NotificationType, PrivateDetails, Report, ReportStatus, ReportType, User, Verification,
} from './domain/types.js';
import { looksLikeSecret, summarise, TEMPLATES } from './domain/verification.js';
import { HANDOVER_ZONES, zoneById } from './domain/zones.js';
import type { Store } from './store/store.js';
import { caseCode, HttpError, newId, now } from './util.js';

export interface NewReportInput {
  type: ReportType;
  category: Category;
  title: string;
  description: string;
  zoneId: string;
  exactLocation?: string;
  timeFrom: string;
  timeTo: string;
  image?: ImagePart;
  privateAnswers?: Record<string, string>;
  attributes?: Attributes;
}

const ACTIVE_MATCH: Match['status'][] = ['suggested', 'verifying', 'approved', 'handoff'];

export class TraceService {
  constructor(private store: Store) {}

  // ---------- helpers ----------
  private async log(reportIds: string[], agent: AgentName, message: string, status: AgentEvent['status'] = 'done') {
    await this.store.put('events', { id: newId('ev'), reportIds, agent, message, status, createdAt: now() });
  }

  private async notify(userId: string, type: NotificationType, title: string, body: string, link: string) {
    const n: Notification = { id: newId('nt'), userId, type, title, body, link, read: false, createdAt: now() };
    await this.store.put('notifications', n);
  }

  private async setStatus(reportId: string, status: ReportStatus) {
    const r = await this.store.get('reports', reportId);
    if (!r || r.status === 'closed' || r.status === 'recovered') return;
    r.status = status;
    r.updatedAt = now();
    await this.store.put('reports', r);
  }

  private async imageFor(r: Report): Promise<ImagePart | undefined> {
    if (!r.imageId) return undefined;
    const img = await this.store.get('images', r.imageId);
    return img ? { mime: img.mime, data: img.data } : undefined;
  }

  async getReport(id: string): Promise<Report> {
    const r = await this.store.get('reports', id);
    if (!r) throw new HttpError(404, 'Report not found.', 'not_found');
    return r;
  }

  private async getMatch(id: string): Promise<Match> {
    const m = await this.store.get('matches', id);
    if (!m) throw new HttpError(404, 'Match not found.', 'not_found');
    return m;
  }

  // ---------- reports ----------
  async createReport(user: User, input: NewReportInput, opts: { demo?: boolean; skipMatching?: boolean; createdAt?: string } = {}) {
    if (input.privateAnswers && Object.values(input.privateAnswers).some(looksLikeSecret)) {
      throw new HttpError(400, 'Private details must not include passwords, PINs, OTPs or long ID numbers.', 'secret_detected');
    }
    if (Date.parse(input.timeTo) < Date.parse(input.timeFrom)) throw new HttpError(400, 'The end time must be after the start time.', 'invalid_time');

    const ts = opts.createdAt ?? now();
    const id = newId('rp');
    let imageId: string | undefined;
    if (input.image) {
      imageId = newId('img');
      await this.store.put('images', { id: imageId, ownerId: user.id, mime: input.image.mime as 'image/jpeg', data: input.image.data, createdAt: ts });
    }

    let attributes = input.attributes;
    let attributesSource: Report['attributesSource'] = 'user';
    if (!attributes) {
      const intake = await intakeAgent({ category: input.category, title: input.title, description: input.description, image: input.image });
      attributes = intake.attributes;
      attributesSource = intake.source;
    }

    const report: Report = {
      id, code: caseCode(), type: input.type, category: input.category, title: input.title.trim(), description: input.description.trim(),
      zoneId: input.zoneId, timeFrom: input.timeFrom, timeTo: input.timeTo, imageId, attributes, attributesSource,
      status: 'open', ownerId: user.id, ownerName: user.name, demo: Boolean(opts.demo), createdAt: ts, updatedAt: ts,
    };
    await this.store.put('reports', report);
    const priv: PrivateDetails = { id, ownerId: user.id, exactLocation: input.exactLocation?.trim() || undefined, answers: input.privateAnswers ?? {} };
    await this.store.put('privateDetails', priv);
    await this.log([id], 'intake', attributesSource === 'ai' ? 'Read the photo and description and suggested attributes.' : attributesSource === 'user' ? 'Saved the attributes confirmed by the reporter.' : 'AI was unavailable, so basic attributes were taken from the text.', attributesSource === 'rules' ? 'fallback' : 'done');

    const matches = opts.skipMatching ? [] : await this.runMatching(report);
    return { report: (await this.store.get('reports', id))!, matches };
  }

  /** Two-stage matching: deterministic pre-filter, then per-pair comparison (Gemini, or rules if offline). */
  async runMatching(subject: Report): Promise<Match[]> {
    const pool = await this.store.list('reports');
    const candidates = prefilter(subject, pool);
    await this.log([subject.id], 'matcher', `Checked ${pool.filter((r) => r.type !== subject.type).length} ${subject.type === 'lost' ? 'found' : 'lost'} reports; ${candidates.length} passed the category, time and place filter.`);
    if (candidates.length === 0) return [];

    const subjectImage = await this.imageFor(subject);
    const existing = await this.store.list('matches');
    const results: Match[] = [];
    let usedFallback = false;

    await Promise.all(candidates.map(async (other) => {
      const lost = subject.type === 'lost' ? subject : other;
      const found = subject.type === 'found' ? subject : other;
      if (existing.some((m) => m.lostId === lost.id && m.foundId === found.id)) return;
      const otherImage = await this.imageFor(other);
      const cmp = await compareAgent(lost, found, { lost: subject.type === 'lost' ? subjectImage : otherImage, found: subject.type === 'found' ? subjectImage : otherImage });
      if (cmp.source === 'rules') usedFallback = true;
      const evidence = [cmp.photo, cmp.description, timeEvidence(lost, found), placeEvidence(lost, found)];
      const score = scoreEvidence(evidence);
      const band = bandFor(score);
      if (!band) return;
      const ts = now();
      const match: Match = {
        id: newId('mt'), lostId: lost.id, foundId: found.id, ownerId: lost.ownerId, finderId: found.ownerId, score, band, evidence,
        uncertainty: cmp.uncertainty, source: cmp.source, status: 'suggested', createdAt: ts, updatedAt: ts,
      };
      await this.store.put('matches', match);
      results.push(match);
    }));

    results.sort((a, b) => b.score - a.score);
    for (const m of results) {
      await this.setStatus(m.lostId, 'possible_match');
      await this.setStatus(m.foundId, 'possible_match');
      const lost = await this.getReport(m.lostId);
      await this.notify(m.ownerId, 'lead', `${m.band === 'strong' ? 'Strong' : m.band === 'possible' ? 'Possible' : 'Weak'} lead for your ${lost.title.toLowerCase()}`, 'TRACE found a report that may be your item. Review the evidence.', `/inbox?match=${m.id}`);
    }
    if (results.length) {
      await this.log([subject.id, ...results.map((m) => (subject.type === 'lost' ? m.foundId : m.lostId))], 'matcher', `Ranked ${results.length} lead${results.length > 1 ? 's' : ''}; best is a ${results[0].band} lead (${results[0].score}/100).`, usedFallback ? 'fallback' : 'done');
      await this.log([subject.id], 'coordinator', 'Notified the owner about the new lead.');
    } else {
      await this.log([subject.id], 'matcher', 'No candidate was close enough to suggest. TRACE will re-check when new reports arrive.', usedFallback ? 'fallback' : 'done');
    }
    return results;
  }

  async closeReport(user: User, id: string) {
    const r = await this.getReport(id);
    if (r.ownerId !== user.id) throw new HttpError(403, 'Only the reporter can close this report.', 'forbidden');
    r.status = 'closed';
    r.updatedAt = now();
    await this.store.put('reports', r);
    for (const m of await this.store.list('matches', (m) => (m.lostId === id || m.foundId === id) && ACTIVE_MATCH.includes(m.status))) {
      m.status = 'dismissed';
      m.updatedAt = now();
      await this.store.put('matches', m);
    }
    await this.log([id], 'coordinator', 'Report closed by the reporter.');
    return r;
  }

  // ---------- verification ----------
  /**
   * "This is mine" on a found report. Reuses the normal match → verification flow:
   * links the claimant's own open lost report of the same category if they have one,
   * otherwise creates a private, claim-only lost report to hold the case.
   * Never approves anything: the finder still reviews the answers.
   */
  async claimFound(user: User, foundId: string) {
    const found = await this.getReport(foundId);
    if (found.type !== 'found') throw new HttpError(400, 'Only found items can be claimed. If you found this item, report it as found.', 'not_claimable');
    if (found.ownerId === user.id) throw new HttpError(403, 'You reported this item as found, so you can’t claim it.', 'forbidden');
    if (!['open', 'possible_match', 'verification_requested'].includes(found.status)) throw new HttpError(409, 'This item is no longer available to claim.', 'conflict');
    if (realmOf(found.ownerId) !== realmOf(user.id)) throw new HttpError(403, 'Demo people and real accounts can’t claim each other’s items.', 'realm');

    const mine = await this.store.list('matches', (m) => m.foundId === foundId && m.ownerId === user.id);
    const active = mine.find((m) => m.status === 'suggested' || m.status === 'verifying');
    if (active) return this.claim(user, active.id);
    if (mine.some((m) => m.status === 'declined')) throw new HttpError(409, 'The finder already reviewed your claim for this item and couldn’t confirm it.', 'conflict');
    if (mine.some((m) => m.status === 'approved' || m.status === 'handoff' || m.status === 'recovered')) throw new HttpError(409, 'Your claim for this item was already approved. Check your Match Inbox.', 'conflict');

    const ts = now();
    const ownLost = (await this.store.list('reports', (r) => r.ownerId === user.id && r.type === 'lost' && r.category === found.category && (r.status === 'open' || r.status === 'possible_match')))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    let lost = ownLost;
    if (!lost) {
      const id = newId('rp');
      lost = {
        id, code: caseCode(), type: 'lost', category: found.category, title: found.title,
        description: `Ownership claim for found item ${found.code}. Details are checked privately.`,
        zoneId: found.zoneId, timeFrom: found.timeFrom, timeTo: found.timeTo, attributes: {}, attributesSource: 'user',
        status: 'open', ownerId: user.id, ownerName: user.name, demo: false, claimOnly: true, createdAt: ts, updatedAt: ts,
      };
      await this.store.put('reports', lost);
      await this.store.put('privateDetails', { id, ownerId: user.id, answers: {} });
    }
    const evidence = lost.claimOnly
      ? (['photo', 'description', 'time', 'place'] as const).map((signal) => ({ signal, level: 'unknown' as const, reason: 'Claimed directly from the found report; not compared.' }))
      : [{ signal: 'photo' as const, level: 'unknown' as const, reason: 'Claimed directly; photos not compared.' }, descriptionEvidenceRules(lost, found), timeEvidence(lost, found), placeEvidence(lost, found)];
    const score = lost.claimOnly ? 0 : scoreEvidence(evidence);
    const match: Match = {
      id: newId('mt'), lostId: lost.id, foundId: found.id, ownerId: user.id, finderId: found.ownerId, score, band: bandFor(score) ?? 'weak', evidence,
      uncertainty: 'The owner claimed this item directly. Only the private questions and the finder’s review decide ownership.',
      source: 'rules', status: 'suggested', direct: true, createdAt: ts, updatedAt: ts,
    };
    await this.store.put('matches', match);
    await this.log([lost.id, found.id], 'coordinator', 'Someone said “This is mine” on the found report. Starting private verification.');
    return this.claim(user, match.id);
  }

  async claim(user: User, matchId: string) {
    const m = await this.getMatch(matchId);
    if (m.ownerId !== user.id) throw new HttpError(403, 'Only the person who reported the lost item can claim this lead.', 'forbidden');
    if (m.verificationId) return (await this.store.get('verifications', m.verificationId))!;
    if (m.status !== 'suggested') throw new HttpError(409, 'This lead is no longer open.', 'conflict');
    const found = await this.getReport(m.foundId);
    const priv = await this.store.get('privateDetails', found.id);
    const templates = TEMPLATES[found.category];
    // Prefer questions the finder answered, so grading has something to compare against.
    const answered = templates.filter((t) => priv?.answers[t.id]?.trim());
    const questions = (answered.length >= 2 ? answered : templates).slice(0, 3).map((t) => ({ id: t.id, prompt: t.prompt }));
    const ts = now();
    const v: Verification = { id: newId('vf'), matchId, claimantId: user.id, finderId: m.finderId, questions, attempts: 0, status: 'awaiting_answers', createdAt: ts, updatedAt: ts };
    await this.store.put('verifications', v);
    m.status = 'verifying';
    m.verificationId = v.id;
    m.updatedAt = ts;
    await this.store.put('matches', m);
    await this.setStatus(m.lostId, 'verification_requested');
    await this.setStatus(m.foundId, 'verification_requested');
    await this.log([m.lostId, m.foundId], 'verifier', `Prepared ${questions.length} private ${found.category.replace('_', ' ')} questions from the finder's notes.`);
    return v;
  }

  async getVerification(user: User, id: string) {
    const v = await this.store.get('verifications', id);
    if (!v || (v.claimantId !== user.id && v.finderId !== user.id)) throw new HttpError(404, 'Verification not found.', 'not_found');
    return v;
  }

  async answer(user: User, id: string, answers: Record<string, string>) {
    const v = await this.getVerification(user, id);
    if (v.claimantId !== user.id) throw new HttpError(403, 'Only the claimant can answer.', 'forbidden');
    if (v.status !== 'awaiting_answers') throw new HttpError(409, 'These answers were already submitted.', 'conflict');
    if (v.attempts >= 2 + (v.moreInfoCount ?? 0)) throw new HttpError(429, 'No attempts left. The finder will review.', 'attempts');
    if (Object.values(answers).some(looksLikeSecret)) throw new HttpError(400, 'Please do not include passwords, PINs, OTPs or ID numbers in answers.', 'secret_detected');
    const m = await this.getMatch(v.matchId);
    const priv = await this.store.get('privateDetails', m.foundId);
    const merged = { ...(v.answers ?? {}), ...answers };
    const { grades, source } = await gradeAgent(v.questions, priv?.answers ?? {}, merged);
    v.answers = merged;
    v.grades = grades;
    v.gradedBy = source;
    v.summary = summarise(grades);
    v.attempts += 1;
    v.status = 'awaiting_review';
    v.updatedAt = now();
    await this.store.put('verifications', v);
    const consistent = grades.filter((g) => g.level === 'consistent').length;
    await this.log([m.lostId, m.foundId], 'verifier', `Compared answers: ${consistent} of ${grades.length} consistent. Sent to the finder for a decision.`, source === 'rules' ? 'fallback' : 'done');
    const found = await this.getReport(m.foundId);
    await this.notify(m.finderId, 'verification_ready', `Someone answered questions about the ${found.title.toLowerCase()}`, `${consistent} of ${grades.length} answers look consistent with your private notes. You decide.`, `/review/${v.id}`);
    return v;
  }

  async decide(user: User, id: string, decision: 'approve' | 'decline' | 'more_info', note?: string) {
    const v = await this.getVerification(user, id);
    if (v.finderId !== user.id) throw new HttpError(403, 'Only the finder can decide.', 'forbidden');
    if (v.status !== 'awaiting_review') throw new HttpError(409, 'This claim is not waiting for review.', 'conflict');
    const m = await this.getMatch(v.matchId);
    const lost = await this.getReport(m.lostId);
    if (decision === 'more_info') {
      const ask = (note ?? '').trim();
      if (ask.length < 5) throw new HttpError(400, 'Tell the claimant what else you would like to know.', 'invalid_input');
      if (looksLikeSecret(ask)) throw new HttpError(400, 'Don’t ask for passwords, PINs, OTPs or ID numbers.', 'secret_detected');
      if ((v.moreInfoCount ?? 0) >= 2) throw new HttpError(409, 'You’ve already asked for more information twice. Please approve or decline.', 'conflict');
      v.moreInfoCount = (v.moreInfoCount ?? 0) + 1;
      v.finderNote = ask;
      v.questions = [...v.questions, { id: `more_${v.moreInfoCount}`, prompt: ask }];
      v.status = 'awaiting_answers';
      v.updatedAt = now();
      await this.store.put('verifications', v);
      await this.log([m.lostId, m.foundId], 'coordinator', 'Finder asked the claimant for more information.');
      await this.notify(m.ownerId, 'more_info', 'The finder has one more question', 'Answer it to continue your claim. Your earlier answers are kept.', `/verify/${v.id}`);
      return { verification: v, match: m };
    }
    v.status = decision === 'approve' ? 'approved' : 'declined';
    v.updatedAt = now();
    await this.store.put('verifications', v);
    m.status = decision === 'approve' ? 'approved' : 'declined';
    m.updatedAt = now();
    await this.store.put('matches', m);
    if (decision === 'approve') {
      await this.log([m.lostId, m.foundId], 'coordinator', 'Finder approved the claim. Waiting for a handover time and place.');
      await this.notify(m.ownerId, 'approved', 'The finder approved your claim', `Pick a handover point for your ${lost.title.toLowerCase()}.`, `/inbox?match=${m.id}`);
    } else {
      // A claim-only placeholder has nothing left to match, so it closes; a real lost report reopens.
      await this.setStatus(m.lostId, lost.claimOnly ? 'closed' : 'open');
      await this.setStatus(m.foundId, 'open');
      await this.log([m.lostId, m.foundId], 'coordinator', 'Finder declined the claim. Both reports are open again.');
      await this.notify(m.ownerId, 'declined', 'The finder could not confirm this lead', 'Your report stays open and TRACE keeps looking.', `/items/${lost.id}`);
    }
    return { verification: v, match: m };
  }

  // ---------- recovery ----------
  async arrangeHandoff(user: User, matchId: string, zoneId: string, time: string, note?: string) {
    const m = await this.getMatch(matchId);
    if (m.ownerId !== user.id && m.finderId !== user.id) throw new HttpError(403, 'Not part of this match.', 'forbidden');
    if (m.status !== 'approved' && m.status !== 'handoff') throw new HttpError(409, 'The finder must approve the claim first.', 'conflict');
    if (!HANDOVER_ZONES.includes(zoneId)) throw new HttpError(400, 'Choose one of the public handover points.', 'invalid_zone');
    m.status = 'handoff';
    m.handoff = { zoneId, time, note: note?.trim() || undefined, confirmedBy: [] };
    m.updatedAt = now();
    await this.store.put('matches', m);
    await this.setStatus(m.lostId, 'handoff_arranged');
    await this.setStatus(m.foundId, 'handoff_arranged');
    const other = user.id === m.ownerId ? m.finderId : m.ownerId;
    await this.log([m.lostId, m.foundId], 'coordinator', `Handover arranged at ${zoneById(zoneId)?.name}.`);
    await this.notify(other, 'handoff', 'Handover arranged', `Meet at ${zoneById(zoneId)?.name}. Confirm in TRACE once the item is handed over.`, `/inbox?match=${m.id}`);
    return m;
  }

  async confirmHandoff(user: User, matchId: string) {
    const m = await this.getMatch(matchId);
    if (m.ownerId !== user.id && m.finderId !== user.id) throw new HttpError(403, 'Not part of this match.', 'forbidden');
    if (m.status !== 'handoff' || !m.handoff) throw new HttpError(409, 'Arrange a handover first.', 'conflict');
    if (!m.handoff.confirmedBy.includes(user.id)) m.handoff.confirmedBy.push(user.id);
    const both = m.handoff.confirmedBy.includes(m.ownerId) && m.handoff.confirmedBy.includes(m.finderId);
    if (both) m.status = 'recovered';
    m.updatedAt = now();
    await this.store.put('matches', m);
    if (both) {
      for (const id of [m.lostId, m.foundId]) await this.setStatus(id, 'recovered');
      await this.log([m.lostId, m.foundId], 'coordinator', 'Both people confirmed the handover. Case recovered.');
      const lost = await this.getReport(m.lostId);
      for (const uid of [m.ownerId, m.finderId]) await this.notify(uid, 'recovered', 'Recovered', `The ${lost.title.toLowerCase()} is back with its owner.`, `/recovered/${m.id}`);
      for (const other of await this.store.list('matches', (x) => x.id !== m.id && (x.lostId === m.lostId || x.foundId === m.foundId) && ACTIVE_MATCH.includes(x.status))) {
        other.status = 'dismissed';
        await this.store.put('matches', other);
      }
    } else {
      await this.log([m.lostId, m.foundId], 'coordinator', 'One person confirmed the handover. Waiting for the other.');
    }
    return m;
  }

  // ---------- reads ----------
  async timeline(reportId: string) {
    const events = await this.store.list('events', (e) => e.reportIds.includes(reportId));
    return events.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async leadsFor(user: User, report: Report) {
    if (report.ownerId !== user.id) return [];
    const matches = await this.store.list('matches', (m) => (report.type === 'lost' ? m.lostId === report.id : m.foundId === report.id) && m.status !== 'dismissed');
    const out = [];
    for (const m of matches.sort((a, b) => b.score - a.score)) {
      const other = await this.store.get('reports', report.type === 'lost' ? m.foundId : m.lostId);
      if (other) out.push({ match: m, report: other });
    }
    return out;
  }

  async inbox(user: User) {
    const matches = await this.store.list('matches', (m) => (m.ownerId === user.id || m.finderId === user.id) && m.status !== 'dismissed');
    const items = [];
    for (const m of matches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      const lost = await this.store.get('reports', m.lostId);
      const found = await this.store.get('reports', m.foundId);
      const verification = m.verificationId ? await this.store.get('verifications', m.verificationId) : undefined;
      if (lost && found) items.push({ match: m, lost, found, role: m.ownerId === user.id ? 'owner' : 'finder', verification: verification ? this.verificationView(user, verification) : undefined });
    }
    return items;
  }

  /** Claimants never see grades of the finder's notes; finders see answers and grades. */
  verificationView(user: User, v: Verification) {
    if (v.finderId === user.id) return v;
    const { grades: _g, summary: _s, gradedBy: _b, ...rest } = v;
    return rest;
  }

  async notifications(user: User) {
    const list = await this.store.list('notifications', (n) => n.userId === user.id);
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);
  }

  async markRead(user: User) {
    for (const n of await this.store.list('notifications', (x) => x.userId === user.id && !x.read)) {
      n.read = true;
      await this.store.put('notifications', n);
    }
  }
}
