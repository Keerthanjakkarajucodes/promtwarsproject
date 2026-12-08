import compression from 'compression';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { intakeAgent } from './ai/agents.js';
import { generateJson, lastModelUsed } from './ai/gemini.js';
import { aiEnabled, config } from './config.js';
import { authMiddleware, firebaseVerifier, issueToken, kindOf, newGuest, PERSONAS, requireUser, requireWriter, type IdTokenVerifier } from './auth.js';
import { answerChat, ChatSchema, geminiChat, type ChatAi } from './help/chat.js';
import { CATEGORIES, type Report, type User } from './domain/types.js';
import { TEMPLATES } from './domain/verification.js';
import { PLACES, placeOf, ZONES } from './domain/zones.js';
import { keywords } from './domain/scoring.js';
import { DEMO_HINTS } from './seed.js';
import { TraceService } from './services.js';
import type { Store } from './store/store.js';
import { HttpError } from './util.js';
import { AnswersSchema, DecisionSchema, HandoffSchema, IntakeSchema, NewReportSchema, SearchSchema, SessionSchema, TokenSchema } from './validation.js';

type Handler = (req: Request, res: Response) => Promise<unknown>;
/** Fields that must never leave the server, whatever route returns the object. */
const SERVER_ONLY = new Set(['tokenHash']);
const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req, res).then((body) => res.type('application/json').send(JSON.stringify(body, (k, v) => (SERVER_ONLY.has(k) ? undefined : v)))).catch(next);

export interface AppOptions {
  /** Verifies Firebase ID tokens. Defaults to Firebase Admin; tests inject a fake. */
  verifyIdToken?: IdTokenVerifier;
  /** The help assistant's model call. Defaults to Gemini; tests inject a fake. */
  chatAi?: ChatAi;
}

/** Report as shown to people other than its reporter: no internal owner id. */
const publicReport = (r: Report, viewer?: User) => {
  if (viewer && viewer.id === r.ownerId) return r;
  const { ownerId: _omit, ...rest } = r;
  return rest;
};

/** The signed-in user as returned to the browser. */
const me = (u: User) => ({ id: u.id, name: u.name, demo: u.demo, kind: kindOf(u), email: kindOf(u) === 'account' ? u.email : undefined });

export function createApp(store: Store, options: AppOptions = {}) {
  const service = new TraceService(store);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '1mb' }));
  // API responses may carry personal data, so browsers and proxies must not cache them by default.
  // Public, static responses (meta, images) opt in to caching explicitly below.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/meta', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    next();
  });
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'rate_limited', message: 'Too many requests. Please wait a minute.' } } }));
  const writeLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'rate_limited', message: 'Too many requests. Please wait a minute.' } } });
  const codeLimit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'rate_limited', message: 'Too many attempts. Please wait a minute.' } } });
  const chatLimit = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'rate_limited', message: 'You’re sending messages quickly. Please wait a minute and try again.' } } });
  app.use(authMiddleware(options.verifyIdToken ?? firebaseVerifier));

  app.get('/api/health', (_req, res) => res.json({ ok: true, ai: aiEnabled(), store: store.kind }));

  // Live Gemini check, cached for 10 minutes so it cannot be used to burn quota.
  let aiCheck: { status: 'ok' | 'failed' | 'off'; model: string | null; checkedAt: string } | null = null;
  app.get('/api/health/ai', writeLimit, h(async () => {
    if (!aiEnabled()) return { status: 'off', model: null, checkedAt: new Date().toISOString() };
    if (aiCheck && Date.now() - Date.parse(aiCheck.checkedAt) < 600_000) return aiCheck;
    try {
      await generateJson<{ ok: boolean }>('Reply with the JSON object {"ok": true} and nothing else.');
      aiCheck = { status: 'ok', model: lastModelUsed, checkedAt: new Date().toISOString() };
    } catch {
      aiCheck = { status: 'failed', model: null, checkedAt: new Date().toISOString() };
    }
    return aiCheck;
  }));

  app.post('/api/session', writeLimit, h(async (req) => {
    const body = SessionSchema.parse(req.body ?? {});
    const user = body.persona ? PERSONAS[body.persona] : newGuest(body.name);
    return { token: issueToken(user), user: me(user) };
  }));

  app.get('/api/me', h(async (req) => ({ user: me(requireUser(req)) })));

  app.get('/api/meta', h(async () => ({
    categories: CATEGORIES,
    places: PLACES.map(({ deskStaff: _staff, areas, ...p }) => ({ ...p, areas: areas.map(({ id, name }) => ({ id, name })) })),
    zones: ZONES.map(({ id, name, placeId }) => ({ id, name, placeId })),
    handoverZones: [],
    questions: TEMPLATES,
    ai: aiEnabled(),
  })));

  // Reports
  app.get('/api/reports', h(async (req) => {
    const q = SearchSchema.parse(req.query);
    const since = q.days ? Date.now() - q.days * 86_400_000 : 0;
    const words = q.q ? [...keywords(q.q)] : [];
    const list = await store.list('reports', (r) =>
      r.status !== 'closed' && !r.claimOnly &&
      (!q.place || placeOf(r) === q.place) && (!q.type || r.type === q.type) && (!q.category || r.category === q.category) && (!q.zone || r.zoneId === q.zone) &&
      Date.parse(r.createdAt) >= since &&
      (words.length === 0 || words.every((w) => `${r.title} ${r.description} ${r.attributes.colour ?? ''} ${r.attributes.brand ?? ''} ${(r.attributes.marks ?? []).join(' ')}`.toLowerCase().includes(w))));
    return { reports: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => publicReport(r, req.user)) };
  }));

  app.get('/api/me/reports', h(async (req) => {
    const user = requireUser(req);
    const reports = await store.list('reports', undefined, { field: 'ownerId', op: '==', value: user.id });
    return { reports: reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
  }));

  app.get('/api/reports/:id', h(async (req) => {
    const report = await service.getReport(String(req.params.id));
    const user = req.user;
    const isOwner = Boolean(user && user.id === report.ownerId);
    const priv = isOwner ? await store.get('privateDetails', report.id) : undefined;
    return {
      report: publicReport(report, user),
      isOwner,
      private: priv ? { exactLocation: priv.exactLocation, answers: priv.answers } : undefined,
      leads: user ? await service.leadsFor(user, report) : [],
      timeline: isOwner ? await service.timeline(report.id) : [],
    };
  }));

  app.post('/api/intake', writeLimit, h(async (req) => {
    requireWriter(req);
    const body = IntakeSchema.parse(req.body);
    return intakeAgent(body);
  }));

  app.post('/api/reports', writeLimit, h(async (req) => {
    const user = requireWriter(req);
    const body = NewReportSchema.parse(req.body);
    const pool = await store.list('reports', (r) => r.type === body.type && r.category === body.category && r.status !== 'closed', { field: 'ownerId', op: '==', value: user.id });
    const duplicate = pool.find((r: Report) => r.title.toLowerCase() === body.title.toLowerCase() && Date.now() - Date.parse(r.createdAt) < 86_400_000);
    if (duplicate && req.query.force !== '1') throw new HttpError(409, 'You already filed a very similar report today.', `duplicate:${duplicate.id}`);
    return service.createReport(user, body);
  }));

  // "This is mine" on a found report: starts private ownership verification for the signed-in claimant.
  app.post('/api/reports/:id/claim', writeLimit, h(async (req) => {
    const user = requireWriter(req);
    const v = await service.claimFound(user, String(req.params.id));
    return { verification: service.verificationView(user, v) };
  }));
  app.post('/api/reports/:id/close', h(async (req) => ({ report: await service.closeReport(requireWriter(req), String(req.params.id)) })));

  app.get('/api/images/:id', async (req, res, next) => {
    try {
      const img = await store.get('images', String(req.params.id));
      if (!img) return res.status(404).end();
      res.setHeader('Content-Type', img.mime);
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.send(Buffer.from(img.data, 'base64'));
    } catch (err) {
      next(err);
    }
  });

  // Matches, verification, recovery
  app.get('/api/inbox', h(async (req) => ({ items: await service.inbox(requireUser(req)) })));
  app.post('/api/matches/:id/claim', writeLimit, h(async (req) => {
    const user = requireWriter(req);
    const v = await service.claim(user, String(req.params.id));
    return { verification: service.verificationView(user, v) };
  }));
  app.get('/api/verifications/:id', h(async (req) => {
    const user = requireUser(req);
    const v = await service.getVerification(user, String(req.params.id));
    const match = await store.get('matches', v.matchId);
    const found = match ? await store.get('reports', match.foundId) : undefined;
    const lost = match ? await store.get('reports', match.lostId) : undefined;
    const hints = found?.demo && user.demo && v.claimantId === user.id ? DEMO_HINTS[found.id] : undefined;
    return { verification: service.verificationView(user, v), match, found, lost, demoHints: hints };
  }));
  app.post('/api/verifications/:id/answers', writeLimit, h(async (req) => {
    const user = requireWriter(req);
    const { answers } = AnswersSchema.parse(req.body);
    return { verification: service.verificationView(user, await service.answer(user, String(req.params.id), answers)) };
  }));
  app.post('/api/verifications/:id/decision', writeLimit, h(async (req) => {
    const { decision, note } = DecisionSchema.parse(req.body);
    return service.decide(requireWriter(req), String(req.params.id), decision, note);
  }));
  app.post('/api/matches/:id/handoff', writeLimit, h(async (req) => {
    const body = HandoffSchema.parse(req.body);
    return { match: await service.arrangeHandoff(requireWriter(req), String(req.params.id), body.zoneId, body.time, body.note, body.method) };
  }));
  app.post('/api/matches/:id/handoff/agree', writeLimit, h(async (req) => ({ match: await service.agreeHandoff(requireWriter(req), String(req.params.id)) })));
  // One-time recovery codes: issued once to the owner, verified by the finder or desk. Strictly rate limited.
  app.post('/api/matches/:id/code', codeLimit, h(async (req) => service.issueRecoveryCode(requireWriter(req), String(req.params.id))));
  app.post('/api/matches/:id/code/verify', codeLimit, h(async (req) => {
    const { code } = TokenSchema.parse(req.body);
    return { match: await service.verifyRecoveryCode(requireWriter(req), String(req.params.id), code) };
  }));
  app.post('/api/matches/:id/code/reissue', codeLimit, h(async (req) => ({ match: await service.requestReissue(requireWriter(req), String(req.params.id)) })));
  app.post('/api/matches/:id/code/reissue/approve', codeLimit, h(async (req) => ({ match: await service.approveReissue(requireWriter(req), String(req.params.id)) })));
  app.get('/api/desk', h(async (req) => ({ handovers: await service.deskQueue(requireWriter(req)) })));
  app.post('/api/desk/verify', codeLimit, h(async (req) => {
    const { code } = TokenSchema.parse(req.body);
    const m = await service.deskVerify(requireWriter(req), code);
    return { matchId: m.id, status: m.status };
  }));
  app.post('/api/matches/:id/confirm', writeLimit, h(async (req) => ({ match: await service.confirmHandoff(requireWriter(req), String(req.params.id)) })));
  app.get('/api/matches/:id', h(async (req) => {
    const user = requireUser(req);
    const m = await store.get('matches', String(req.params.id));
    if (!m || (m.ownerId !== user.id && m.finderId !== user.id)) throw new HttpError(404, 'Match not found.', 'not_found');
    return { match: m, lost: await store.get('reports', m.lostId), found: await store.get('reports', m.foundId) };
  }));

  // Notifications
  app.get('/api/notifications', h(async (req) => ({ notifications: await service.notifications(requireUser(req)) })));
  app.post('/api/notifications/read', h(async (req) => {
    await service.markRead(requireUser(req));
    return { ok: true };
  }));

  // Help assistant: grounded in the FAQ and public-safe report search. Message content is never logged.
  app.post('/api/chat', chatLimit, h(async (req) => answerChat(store, ChatSchema.parse(req.body ?? {}), options.chatAi ?? geminiChat)));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found.', 'not_found')));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: { code: 'invalid_input', message: err.issues[0]?.message ?? 'Invalid input.', fields: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) } });
    }
    if (err instanceof HttpError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'too_large', message: 'That photo is too large.' } });
    }
    console.error('[api] unexpected error', err instanceof Error ? err.message : 'unknown');
    return res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong. Please try again.' } });
  });

  return { app, service };
}
