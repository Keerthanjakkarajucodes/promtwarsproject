import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/createApp.js';
import { issueToken, publicName, verifyToken, type IdTokenVerifier } from '../src/auth.js';
import { MemoryStore } from '../src/store/memoryStore.js';

const H = 3_600_000;
const iso = (hoursAgo: number) => new Date(Date.now() - hoursAgo * H).toISOString();
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

// A fake Firebase verifier: "valid" JWT-shaped tokens map to fixed accounts; anything else is rejected.
const ACCOUNTS: Record<string, { uid: string; email: string; name?: string }> = {
  'h.alice.sig': { uid: 'alice-uid', email: 'alice@example.com', name: 'Alice Fernandes' },
  'h.bob.sig': { uid: 'bob-uid', email: 'bob@example.com' },
  'h.carol.sig': { uid: 'carol-uid', email: 'carol@example.com', name: 'Carol' },
};
const verifier: IdTokenVerifier = async (t) => ACCOUNTS[t] ?? null;
const bearer = (t: string) => `Bearer ${t}`;

const lostBag = { type: 'lost', category: 'bag', title: 'Grey laptop backpack', description: 'Grey backpack with a laptop sleeve and a red keychain', placeId: 'northfield-campus', zoneId: 'library', exactLocation: 'Second floor, desk 14', timeFrom: iso(6), timeTo: iso(4) };
const foundBag = { type: 'found', category: 'bag', title: 'Grey backpack', description: 'Grey backpack with laptop sleeve and red keychain', placeId: 'northfield-campus', zoneId: 'library', exactLocation: 'Reading room shelf B', timeFrom: iso(4), timeTo: iso(3), image: { mime: 'image/png', data: PIXEL }, privateAnswers: { contents: 'blue notebook and charger', keychain: 'red rubber duck' } };

describe('Firebase accounts', () => {
  let app: ReturnType<typeof createApp>['app'];
  beforeEach(() => {
    app = createApp(new MemoryStore(), { verifyIdToken: verifier }).app;
  });

  it('accepts a verified Firebase ID token and returns the account', async () => {
    const res = await request(app).get('/api/me').set('Authorization', bearer('h.alice.sig'));
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: 'fb_alice-uid', name: 'Alice F.', kind: 'account', demo: false });
  });

  it('rejects invalid, expired or forged ID tokens', async () => {
    expect((await request(app).get('/api/me').set('Authorization', bearer('h.mallory.sig'))).status).toBe(401);
    expect((await request(app).get('/api/me').set('Authorization', bearer('not-a-token'))).status).toBe(401);
    expect((await request(app).post('/api/reports').set('Authorization', bearer('a.b.c')).send(lostBag)).status).toBe(401);
  });

  it('never lets a signed demo/guest session impersonate an account', () => {
    const forged = issueToken({ id: 'fb_alice-uid', name: 'Alice F.', demo: false, kind: 'account' });
    expect(verifyToken(forged)).toBeNull();
  });

  it('derives a short public name', () => {
    expect(publicName('Priya Ramesh Kumar', 'p@x.com')).toBe('Priya K.');
    expect(publicName(undefined, 'bob.smith@example.com')).toBe('Bobsmith');
    expect(publicName('<script>', undefined)).toBe('script');
  });

  it('links reports to the account and keeps private details owner-only', async () => {
    const created = await request(app).post('/api/reports').set('Authorization', bearer('h.alice.sig')).send(lostBag);
    expect(created.status).toBe(200);
    const id = created.body.report.id as string;
    expect(created.body.report.ownerId).toBe('fb_alice-uid');

    const mine = await request(app).get('/api/me/reports').set('Authorization', bearer('h.alice.sig'));
    expect(mine.body.reports.map((r: { id: string }) => r.id)).toContain(id);
    const bobs = await request(app).get('/api/me/reports').set('Authorization', bearer('h.bob.sig'));
    expect(bobs.body.reports).toHaveLength(0);

    const asOwner = await request(app).get(`/api/reports/${id}`).set('Authorization', bearer('h.alice.sig'));
    expect(asOwner.body.private.exactLocation).toBe('Second floor, desk 14');
    const asOther = await request(app).get(`/api/reports/${id}`).set('Authorization', bearer('h.bob.sig'));
    expect(asOther.body.private).toBeUndefined();
    expect(asOther.body.report.ownerId).toBeUndefined();
    expect(JSON.stringify(asOther.body)).not.toContain('desk 14');
    const anon = await request(app).get('/api/reports');
    expect(JSON.stringify(anon.body)).not.toContain('desk 14');
    expect(JSON.stringify(anon.body)).not.toContain('fb_alice-uid');
  });

  it('enforces ownership on the backend for close, claim, review and handover', async () => {
    const lost = await request(app).post('/api/reports').set('Authorization', bearer('h.alice.sig')).send(lostBag);
    const found = await request(app).post('/api/reports').set('Authorization', bearer('h.bob.sig')).send(foundBag);
    expect(found.status).toBe(200);
    const match = found.body.matches[0] as { id: string };
    expect(match).toBeDefined();

    // Carol is a third, unrelated account.
    expect((await request(app).post(`/api/reports/${lost.body.report.id}/close`).set('Authorization', bearer('h.carol.sig'))).status).toBe(403);
    expect((await request(app).post(`/api/matches/${match.id}/claim`).set('Authorization', bearer('h.carol.sig'))).status).toBe(403);
    expect((await request(app).post(`/api/matches/${match.id}/claim`).set('Authorization', bearer('h.bob.sig'))).status).toBe(403);
    expect((await request(app).get(`/api/matches/${match.id}`).set('Authorization', bearer('h.carol.sig'))).status).toBe(404);
    const carolInbox = await request(app).get('/api/inbox').set('Authorization', bearer('h.carol.sig'));
    expect(carolInbox.body.items).toHaveLength(0);

    const claim = await request(app).post(`/api/matches/${match.id}/claim`).set('Authorization', bearer('h.alice.sig'));
    expect(claim.status).toBe(200);
    const vid = claim.body.verification.id as string;
    expect([403, 404]).toContain((await request(app).get(`/api/verifications/${vid}`).set('Authorization', bearer('h.carol.sig'))).status);
    await request(app).post(`/api/verifications/${vid}/answers`).set('Authorization', bearer('h.alice.sig')).send({ answers: { contents: 'a blue notebook and charger', keychain: 'rubber duck' } });
    // Only the finder can decide; the claimant cannot approve themselves.
    expect([403, 404]).toContain((await request(app).post(`/api/verifications/${vid}/decision`).set('Authorization', bearer('h.alice.sig')).send({ decision: 'approve' })).status);
    expect([403, 404]).toContain((await request(app).post(`/api/verifications/${vid}/decision`).set('Authorization', bearer('h.carol.sig')).send({ decision: 'approve' })).status);
    expect((await request(app).post(`/api/verifications/${vid}/decision`).set('Authorization', bearer('h.bob.sig')).send({ decision: 'approve' })).status).toBe(200);
    expect([403, 404]).toContain((await request(app).post(`/api/matches/${match.id}/confirm`).set('Authorization', bearer('h.carol.sig'))).status);
    // The claimant never sees the finder's private answers.
    const v = await request(app).get(`/api/verifications/${vid}`).set('Authorization', bearer('h.alice.sig'));
    expect(JSON.stringify(v.body)).not.toContain('red rubber duck');
    expect(JSON.stringify(v.body)).not.toContain('Reading room');
  });

  it('keeps demo personas apart from real accounts', async () => {
    const demoAuth = `Bearer ${(await request(app).post('/api/session').send({ persona: 'aanya' })).body.token as string}`;
    const me = await request(app).get('/api/me').set('Authorization', demoAuth);
    expect(me.body.user.kind).toBe('demo');
    await request(app).post('/api/reports').set('Authorization', demoAuth).send(lostBag);
    const found = await request(app).post('/api/reports').set('Authorization', bearer('h.bob.sig')).send(foundBag);
    // Bob's real found report must not be matched with the shared demo persona's lost report.
    expect(found.body.matches).toHaveLength(0);
  });
});
