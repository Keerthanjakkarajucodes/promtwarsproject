import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/createApp.js';
import { MemoryStore } from '../src/store/memoryStore.js';

// AI is disabled in tests (no GEMINI_API_KEY), so the rule-based fallbacks are exercised.
const H = 3_600_000;
const iso = (hoursAgo: number) => new Date(Date.now() - hoursAgo * H).toISOString();
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

async function session(app: ReturnType<typeof createApp>['app'], persona?: string) {
  const res = await request(app).post('/api/session').send(persona ? { persona } : {});
  return `Bearer ${res.body.token as string}`;
}

describe('TRACE API', () => {
  let app: ReturnType<typeof createApp>['app'];
  beforeEach(() => {
    app = createApp(new MemoryStore()).app;
  });

  it('marks personal responses no-store and lets public metadata be cached briefly', async () => {
    const health = await request(app).get('/api/health');
    expect(health.headers['cache-control']).toBe('no-store');
    const meta = await request(app).get('/api/meta');
    expect(meta.headers['cache-control']).toBe('public, max-age=300');
  });

  it('compresses large responses', async () => {
    const meta = await request(app).get('/api/meta').set('Accept-Encoding', 'gzip');
    expect(meta.headers['content-encoding']).toBe('gzip');
  });

  it('reports health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ai).toBe(false);
  });

  it('only allows the TRACE web origins via CORS', async () => {
    const ok = await request(app).get('/api/health').set('Origin', 'https://promtwarsproject.vercel.app');
    expect(ok.headers['access-control-allow-origin']).toBe('https://promtwarsproject.vercel.app');
    const bad = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('reports AI as off without a key', async () => {
    expect((await request(app).get('/api/health/ai')).body.status).toBe('off');
  });

  it('rejects unauthenticated writes and invalid input', async () => {
    expect((await request(app).post('/api/reports').send({})).status).toBe(401);
    const guest = await session(app);
    const blocked = await request(app).post('/api/reports').set('Authorization', guest).send({ type: 'lost', title: 'x' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('sign_in_required');
    const auth = await session(app, 'meera');
    const res = await request(app).post('/api/reports').set('Authorization', auth).send({ type: 'lost', title: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_input');
  });

  it('rejects tampered tokens', async () => {
    const auth = await session(app, 'aanya');
    const res = await request(app).get('/api/me').set('Authorization', `${auth}x`);
    expect(res.status).toBe(401);
  });

  it('requires private details and blocks secrets on found reports', async () => {
    const auth = await session(app, 'ravi');
    const base = { type: 'found', category: 'bag', title: 'Navy backpack', description: 'Navy blue backpack with zip pocket', placeId: 'northfield-campus', zoneId: 'library', timeFrom: iso(2), timeTo: iso(1), image: { mime: 'image/png', data: PIXEL } };
    expect((await request(app).post('/api/reports').set('Authorization', auth).send(base)).status).toBe(400);
    const secret = await request(app).post('/api/reports').set('Authorization', auth).send({ ...base, privateAnswers: { contents: 'phone passcode 1234', keychain: 'duck' } });
    expect(secret.body.error.code).toBe('secret_detected');
  });

  it('runs the full journey: report → match → verify → approve → handover → recovered, keeping private data private', async () => {
    const ravi = await session(app, 'ravi');
    const aanya = await session(app, 'aanya');
    const meera = await session(app, 'meera');

    const found = await request(app).post('/api/reports').set('Authorization', ravi).send({
      type: 'found', category: 'bag', title: 'Navy Wildcraft backpack', description: 'Navy blue Wildcraft backpack with a front zip pocket', placeId: 'northfield-campus', zoneId: 'library',
      exactLocation: 'Reading room table 12', timeFrom: iso(1.5), timeTo: iso(1.2), image: { mime: 'image/png', data: PIXEL },
      privateAnswers: { contents: 'blue spiral notebook and steel water bottle', keychain: 'tiny eiffel tower keychain', damage: 'small tear near left strap' },
    });
    expect(found.status).toBe(200);
    const foundId = found.body.report.id as string;

    // Public views never include private details.
    const pub = await request(app).get(`/api/reports/${foundId}`).set('Authorization', meera);
    expect(JSON.stringify(pub.body)).not.toContain('Reading room');
    expect(JSON.stringify(pub.body)).not.toContain('eiffel');

    const lost = await request(app).post('/api/reports').set('Authorization', aanya).send({
      type: 'lost', category: 'bag', title: 'Blue backpack', description: 'Dark blue Wildcraft backpack with zip pocket, left in the library', placeId: 'northfield-campus', zoneId: 'library', timeFrom: iso(2.5), timeTo: iso(1.6),
    });
    expect(lost.status).toBe(200);
    expect(lost.body.matches.length).toBe(1);
    const match = lost.body.matches[0];
    expect(match.evidence.map((e: { signal: string }) => e.signal)).toEqual(['photo', 'description', 'time', 'place']);
    expect(match.source).toBe('rules');

    // Duplicate detection
    const dup = await request(app).post('/api/reports').set('Authorization', aanya).send({ type: 'lost', category: 'bag', title: 'Blue backpack', description: 'Dark blue Wildcraft backpack again', placeId: 'northfield-campus', zoneId: 'library', timeFrom: iso(2.5), timeTo: iso(1.6) });
    expect(dup.status).toBe(409);

    // Only the owner can claim
    expect((await request(app).post(`/api/matches/${match.id}/claim`).set('Authorization', meera)).status).toBe(403);
    const claim = await request(app).post(`/api/matches/${match.id}/claim`).set('Authorization', aanya);
    const v = claim.body.verification;
    expect(v.questions.length).toBe(3);
    expect(JSON.stringify(claim.body)).not.toContain('eiffel');

    const answered = await request(app).post(`/api/verifications/${v.id}/answers`).set('Authorization', aanya).send({
      answers: { contents: 'a blue notebook and a steel bottle', keychain: 'an eiffel tower keychain', damage: "I don't know" },
    });
    expect(answered.status).toBe(200);
    expect(answered.body.verification.grades).toBeUndefined(); // claimant does not see grading

    const review = await request(app).get(`/api/verifications/${v.id}`).set('Authorization', ravi);
    expect(review.body.verification.summary).toBe('strong');

    expect((await request(app).post(`/api/verifications/${v.id}/decision`).set('Authorization', aanya).send({ decision: 'approve' })).status).toBe(403);
    expect((await request(app).post(`/api/verifications/${v.id}/decision`).set('Authorization', ravi).send({ decision: 'approve' })).status).toBe(200);

    const hand = await request(app).post(`/api/matches/${match.id}/handoff`).set('Authorization', ravi).send({ placeId: 'northfield-campus', zoneId: 'library', time: iso(-1) });
    expect(hand.body.match.status).toBe('handoff');
    // No code before both agree; finder can't confirm without verifying a code.
    expect((await request(app).post(`/api/matches/${match.id}/code`).set('Authorization', aanya)).status).toBe(409);
    await request(app).post(`/api/matches/${match.id}/handoff/agree`).set('Authorization', aanya);
    expect((await request(app).post(`/api/matches/${match.id}/confirm`).set('Authorization', ravi)).body.error.code).toBe('code_required');
    const issued = await request(app).post(`/api/matches/${match.id}/code`).set('Authorization', aanya);
    expect(issued.body.code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    const c1 = await request(app).post(`/api/matches/${match.id}/code/verify`).set('Authorization', ravi).send({ code: issued.body.code });
    expect(c1.body.match.status).toBe('handoff');
    expect(JSON.stringify(c1.body)).not.toContain('tokenHash');
    const c2 = await request(app).post(`/api/matches/${match.id}/confirm`).set('Authorization', aanya);
    expect(c2.body.match.status).toBe('recovered');

    const mine = await request(app).get('/api/me/reports').set('Authorization', aanya);
    expect(mine.body.reports[0].status).toBe('recovered');
    const notes = await request(app).get('/api/notifications').set('Authorization', aanya);
    expect(notes.body.notifications.map((n: { type: string }) => n.type)).toEqual(expect.arrayContaining(['lead', 'approved', 'recovered']));
    const detail = await request(app).get(`/api/reports/${lost.body.report.id}`).set('Authorization', aanya);
    expect(detail.body.timeline.map((e: { agent: string }) => e.agent)).toEqual(expect.arrayContaining(['intake', 'matcher', 'verifier', 'coordinator']));
  });

  it('searches and filters reports', async () => {
    const ravi = await session(app, 'ravi');
    await request(app).post('/api/reports').set('Authorization', ravi).send({ type: 'lost', category: 'keys', title: 'House keys', description: 'Three keys with duck keychain', placeId: 'northfield-campus', zoneId: 'sports', timeFrom: iso(3), timeTo: iso(2) });
    expect((await request(app).get('/api/reports?q=duck')).body.reports.length).toBe(1);
    expect((await request(app).get('/api/reports?q=duck&type=found')).body.reports.length).toBe(0);
    expect((await request(app).get('/api/reports?category=nope')).status).toBe(400);
  });
});
