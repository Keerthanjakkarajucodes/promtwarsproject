import request from 'supertest';
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { createApp } from '../src/createApp.js';
import type { IdTokenVerifier } from '../src/auth.js';
import { MemoryStore } from '../src/store/memoryStore.js';

const H = 3_600_000;
const iso = (hoursAgo: number) => new Date(Date.now() - hoursAgo * H).toISOString();
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
let authTime = Math.floor(Date.now() / 1000);
const ACCOUNTS: Record<string, { uid: string; email: string; name: string }> = {
  owner: { uid: 'owner', email: 'o@x.com', name: 'Olivia Owner' },
  finder: { uid: 'finder', email: 'f@x.com', name: 'Farhan Finder' },
  other: { uid: 'other', email: 'x@x.com', name: 'Oscar Other' },
};
const verifier: IdTokenVerifier = async (t) => {
  const a = ACCOUNTS[t.split('.')[1]];
  return a ? { ...a, authTime } : null;
};
const as = (who: string) => `Bearer h.${who}.sig`;

const jacket = { type: 'found', category: 'accessory', placeId: 'riverside-fest', zoneId: 'fest-main-stage', title: 'Denim jacket', description: 'Blue denim jacket with patches near the stage', exactLocation: 'Barrier 3, left side', timeFrom: iso(3), timeTo: iso(2), image: { mime: 'image/png', data: PIXEL }, privateAnswers: { look: 'red guitar patch on the back', marks: 'missing top button' } };

async function approvedMatch(app: ReturnType<typeof createApp>['app'], found = jacket) {
  const f = await request(app).post('/api/reports').set('Authorization', as('finder')).send(found);
  const v = (await request(app).post(`/api/reports/${f.body.report.id}/claim`).set('Authorization', as('owner'))).body.verification;
  await request(app).post(`/api/verifications/${v.id}/answers`).set('Authorization', as('owner')).send({ answers: { look: 'red guitar patch', marks: 'top button missing' } });
  await request(app).post(`/api/verifications/${v.id}/decision`).set('Authorization', as('finder')).send({ decision: 'approve' });
  return { matchId: v.matchId as string, foundId: f.body.report.id as string };
}

describe('places', () => {
  it('lists configurable places with their own areas and handoff points', async () => {
    const { app } = createApp(new MemoryStore());
    const meta = (await request(app).get('/api/meta')).body;
    expect(meta.places.map((p: { type: string }) => p.type).sort()).toEqual(['campus', 'event', 'public_venue']);
    const park = meta.places.find((p: { id: string }) => p.id === 'lakeside-park');
    expect(park.handoffPoints.some((h: { staffed: boolean }) => h.staffed)).toBe(false); // never invents a desk
    expect(JSON.stringify(meta)).not.toContain('deskStaff');
  });

  it('requires a place and an area inside it', async () => {
    const { app } = createApp(new MemoryStore(), { verifyIdToken: verifier });
    const { placeId: _p, ...noPlace } = jacket;
    expect((await request(app).post('/api/reports').set('Authorization', as('finder')).send(noPlace)).body.error.message).toMatch(/place/i);
    const wrong = await request(app).post('/api/reports').set('Authorization', as('finder')).send({ ...jacket, zoneId: 'library' });
    expect(wrong.body.error.message).toMatch(/inside the selected place/);
    const desk = await request(app).post('/api/reports').set('Authorization', as('finder')).send({ ...jacket, placeId: 'lakeside-park', zoneId: 'park-play', heldAt: 'park-cafe' });
    expect(desk.status).toBe(400);
  });

  it('never matches reports from different places', async () => {
    const { app } = createApp(new MemoryStore(), { verifyIdToken: verifier });
    await request(app).post('/api/reports').set('Authorization', as('owner')).send({ type: 'lost', category: 'accessory', placeId: 'northfield-campus', zoneId: 'library', title: 'Denim jacket', description: 'Blue denim jacket with patches', timeFrom: iso(4), timeTo: iso(2) });
    const f = await request(app).post('/api/reports').set('Authorization', as('finder')).send(jacket);
    expect(f.body.matches).toHaveLength(0);
  });
});

describe('one-time recovery code', () => {
  let app: ReturnType<typeof createApp>['app'];
  beforeEach(() => {
    authTime = Math.floor(Date.now() / 1000);
    app = createApp(new MemoryStore(), { verifyIdToken: verifier }).app;
  });
  afterEach(() => vi.useRealTimers());

  const agree = async (matchId: string, point = 'fest-help') => {
    await request(app).post(`/api/matches/${matchId}/handoff`).set('Authorization', as('finder')).send({ zoneId: point, time: iso(-1) });
    return request(app).post(`/api/matches/${matchId}/handoff/agree`).set('Authorization', as('owner'));
  };

  it('is only issued after approval and agreement, once, to the owner only', async () => {
    const { matchId } = await approvedMatch(app);
    expect((await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).status).toBe(409);
    await request(app).post(`/api/matches/${matchId}/handoff`).set('Authorization', as('finder')).send({ zoneId: 'library', time: iso(-1) }).expect(400); // not this place's point
    await agree(matchId);
    expect((await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('finder'))).status).toBe(403);
    expect((await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('other'))).status).toBe(403);
    const first = await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'));
    expect(first.status).toBe(200);
    expect((await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).body.error.code).toBe('already_issued');
    // The code never appears in any other response.
    const views = [
      await request(app).get(`/api/matches/${matchId}`).set('Authorization', as('owner')),
      await request(app).get('/api/inbox').set('Authorization', as('finder')),
      await request(app).get('/api/reports'),
    ];
    for (const v of views) {
      expect(JSON.stringify(v.body)).not.toContain(first.body.code);
      expect(JSON.stringify(v.body)).not.toContain('tokenHash');
    }
  });

  it('rejects unauthorised verifiers, wrong codes, reuse and locks after 5 failures', async () => {
    const { matchId } = await approvedMatch(app);
    await agree(matchId);
    const { code } = (await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).body;
    expect((await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('other')).send({ code })).status).toBe(403);
    expect((await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('owner')).send({ code })).status).toBe(403);
    const bad = await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('finder')).send({ code: 'AAAAA-AAAAA' });
    expect(bad.body.error.code).toBe('code_mismatch');
    const ok = await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('finder')).send({ code: code.toLowerCase().replace('-', ' ') });
    expect(ok.status).toBe(200);
    expect((await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('finder')).send({ code })).body.error.code).toBe('code_used');
  });

  it('locks a code after 5 wrong attempts, and the route itself is rate limited', async () => {
    const second = await approvedMatch(app, { ...jacket, title: 'Black cap', category: 'accessory' });
    await agree(second.matchId);
    await request(app).post(`/api/matches/${second.matchId}/code`).set('Authorization', as('owner'));
    let last;
    for (let i = 0; i < 6; i++) last = await request(app).post(`/api/matches/${second.matchId}/code/verify`).set('Authorization', as('finder')).send({ code: `WRONG-${i}AAAA` });
    expect(last!.body.error.code).toBe('code_locked');
    let limited;
    for (let i = 0; i < 6; i++) limited = await request(app).post(`/api/matches/${second.matchId}/code/verify`).set('Authorization', as('finder')).send({ code: 'AAAAA-AAAAA' });
    expect(limited!.status).toBe(429);
  });

  it('expires', async () => {
    const { matchId } = await approvedMatch(app);
    await agree(matchId);
    const { code, expiresAt } = (await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).body;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse(expiresAt) + 1000);
    expect((await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('finder')).send({ code })).body.error.code).toBe('code_expired');
  });

  it('reissue needs a recent sign-in and the finder’s approval, and kills the old code', async () => {
    const { matchId } = await approvedMatch(app);
    await agree(matchId);
    const old = (await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).body.code;
    authTime = Math.floor(Date.now() / 1000) - 3600;
    expect((await request(app).post(`/api/matches/${matchId}/code/reissue`).set('Authorization', as('owner'))).body.error.code).toBe('reauth_required');
    authTime = Math.floor(Date.now() / 1000);
    expect((await request(app).post(`/api/matches/${matchId}/code/reissue`).set('Authorization', as('owner'))).status).toBe(200);
    expect((await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).status).toBe(409); // not until the finder approves
    expect((await request(app).post(`/api/matches/${matchId}/code/reissue/approve`).set('Authorization', as('owner'))).status).toBe(403);
    expect((await request(app).post(`/api/matches/${matchId}/code/reissue/approve`).set('Authorization', as('finder'))).status).toBe(200);
    expect((await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('finder')).send({ code: old })).body.error.code).toBe('no_code');
    const fresh = (await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).body.code;
    expect(fresh).not.toBe(old);
    expect((await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('finder')).send({ code: fresh })).status).toBe(200);
  });

  it('lets an authorised desk verify desk handovers, and nobody else', async () => {
    const { matchId, foundId } = await approvedMatch(app);
    await agree(matchId, 'fest-help');
    const { code } = (await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).body;
    const desk = `Bearer ${(await request(app).post('/api/session').send({ persona: 'desk' })).body.token as string}`;
    const meera = `Bearer ${(await request(app).post('/api/session').send({ persona: 'meera' })).body.token as string}`;
    expect((await request(app).post('/api/desk/verify').set('Authorization', meera).send({ code })).status).toBe(403);
    expect((await request(app).post('/api/desk/verify').set('Authorization', as('other')).send({ code })).status).toBe(403);
    const queue = (await request(app).get('/api/desk').set('Authorization', desk)).body.handovers;
    expect(queue[0]).toMatchObject({ matchId, codeIssued: true, verified: false });
    expect(JSON.stringify(queue)).not.toContain('Barrier 3');
    expect((await request(app).post('/api/desk/verify').set('Authorization', desk).send({ code: 'ZZZZZ-ZZZZZ' })).status).toBe(400);
    expect((await request(app).post('/api/desk/verify').set('Authorization', desk).send({ code })).status).toBe(200);
    const done = await request(app).post(`/api/matches/${matchId}/confirm`).set('Authorization', as('owner'));
    expect(done.body.match.status).toBe('recovered');
    expect((await request(app).get(`/api/reports/${foundId}`)).body.report.status).toBe('recovered');
  });
});
