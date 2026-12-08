import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/createApp.js';
import type { IdTokenVerifier } from '../src/auth.js';
import { MemoryStore } from '../src/store/memoryStore.js';

const H = 3_600_000;
const iso = (hoursAgo: number) => new Date(Date.now() - hoursAgo * H).toISOString();
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const ACCOUNTS: Record<string, { uid: string; email: string; name: string }> = {
  owner: { uid: 'owner', email: 'o@x.com', name: 'Olivia Owner' },
  finder: { uid: 'finder', email: 'f@x.com', name: 'Farhan Finder' },
  other: { uid: 'other', email: 'x@x.com', name: 'Oscar Other' },
};
const verifier: IdTokenVerifier = async (t) => ACCOUNTS[t.split('.')[1]] ?? null;
const as = (who: string) => `Bearer h.${who}.sig`;

const foundCalc = { type: 'found', category: 'electronics', title: 'Casio calculator', description: 'Grey Casio scientific calculator with a cover', placeId: 'northfield-campus', zoneId: 'academic-a', exactLocation: 'Room 204, back row', timeFrom: iso(3), timeTo: iso(2), image: { mime: 'image/png', data: PIXEL }, privateAnswers: { marks: 'initials R.K. scratched on the back', case: 'green slide cover' } };

describe('"This is mine" on a found report', () => {
  let app: ReturnType<typeof createApp>['app'];
  let foundId: string;
  beforeEach(async () => {
    app = createApp(new MemoryStore(), { verifyIdToken: verifier }).app;
    const res = await request(app).post('/api/reports').set('Authorization', as('finder')).send(foundCalc);
    foundId = res.body.report.id;
  });

  it('starts private verification with the saved questions and hides the finder’s notes', async () => {
    const res = await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('owner'));
    expect(res.status).toBe(200);
    const v = res.body.verification;
    expect(v.status).toBe('awaiting_answers');
    expect(v.questions.map((q: { id: string }) => q.id)).toEqual(expect.arrayContaining(['marks', 'case']));
    const body = JSON.stringify((await request(app).get(`/api/verifications/${v.id}`).set('Authorization', as('owner'))).body);
    for (const secret of ['R.K.', 'green slide cover', 'Room 204']) expect(body).not.toContain(secret);
    // The placeholder lost report is private: not in public lists.
    const list = await request(app).get('/api/reports');
    expect(list.body.reports.filter((r: { type: string }) => r.type === 'lost')).toHaveLength(0);
    // Clicking again resumes the same verification.
    const again = await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('owner'));
    expect(again.body.verification.id).toBe(v.id);
  });

  it('refuses claims on lost reports, own reports, guests and demo/real mixing', async () => {
    const lost = await request(app).post('/api/reports').set('Authorization', as('owner')).send({ type: 'lost', category: 'bag', title: 'Red tote bag', description: 'Red canvas tote with books inside', placeId: 'northfield-campus', zoneId: 'library', timeFrom: iso(5), timeTo: iso(4) });
    expect((await request(app).post(`/api/reports/${lost.body.report.id}/claim`).set('Authorization', as('other'))).body.error.code).toBe('not_claimable');
    expect((await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('finder'))).status).toBe(403);
    expect((await request(app).post(`/api/reports/${foundId}/claim`)).status).toBe(401);
    const guest = `Bearer ${(await request(app).post('/api/session').send({})).body.token as string}`;
    expect((await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', guest)).status).toBe(403);
    const demo = `Bearer ${(await request(app).post('/api/session').send({ persona: 'meera' })).body.token as string}`;
    expect((await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', demo)).body.error.code).toBe('realm');
  });

  it('never auto-approves: the finder can ask for more info, then approve, then both confirm', async () => {
    const { verification } = (await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('owner'))).body;
    const vid = verification.id as string;
    const answered = await request(app).post(`/api/verifications/${vid}/answers`).set('Authorization', as('owner')).send({ answers: { marks: 'R.K. initials scratched on back', case: 'green slide cover' } });
    expect(answered.body.verification.status).toBe('awaiting_review'); // strong answers still wait for the finder

    // Claimant can't decide; finder asks for more info.
    expect((await request(app).post(`/api/verifications/${vid}/decision`).set('Authorization', as('owner')).send({ decision: 'approve' })).status).toBe(403);
    expect((await request(app).post(`/api/verifications/${vid}/decision`).set('Authorization', as('finder')).send({ decision: 'more_info' })).status).toBe(400);
    const more = await request(app).post(`/api/verifications/${vid}/decision`).set('Authorization', as('finder')).send({ decision: 'more_info', note: 'What model number is printed on the front?' });
    expect(more.status).toBe(200);
    const asClaimant = (await request(app).get(`/api/verifications/${vid}`).set('Authorization', as('owner'))).body.verification;
    expect(asClaimant.status).toBe('awaiting_answers');
    expect(asClaimant.finderNote).toBe('What model number is printed on the front?');
    expect(asClaimant.grades).toBeUndefined();
    const notes = (await request(app).get('/api/notifications').set('Authorization', as('owner'))).body.notifications;
    expect(notes[0].type).toBe('more_info');

    const second = await request(app).post(`/api/verifications/${vid}/answers`).set('Authorization', as('owner')).send({ answers: { more_1: 'fx-991EX' } });
    expect(second.body.verification.status).toBe('awaiting_review');
    const review = (await request(app).get(`/api/verifications/${vid}`).set('Authorization', as('finder'))).body.verification;
    expect(review.answers).toMatchObject({ marks: expect.any(String), more_1: 'fx-991EX' });

    expect((await request(app).post(`/api/verifications/${vid}/decision`).set('Authorization', as('finder')).send({ decision: 'approve' })).status).toBe(200);
    const matchId = verification.matchId as string;
    expect((await request(app).post(`/api/matches/${matchId}/handoff`).set('Authorization', as('owner')).send({ placeId: 'northfield-campus', zoneId: 'library', time: iso(-2) })).status).toBe(200);
    await request(app).post(`/api/matches/${matchId}/handoff/agree`).set('Authorization', as('finder'));
    const { code } = (await request(app).post(`/api/matches/${matchId}/code`).set('Authorization', as('owner'))).body;
    await request(app).post(`/api/matches/${matchId}/confirm`).set('Authorization', as('owner'));
    expect((await request(app).get(`/api/reports/${foundId}`)).body.report.status).toBe('handoff_arranged');
    const done = await request(app).post(`/api/matches/${matchId}/code/verify`).set('Authorization', as('finder')).send({ code });
    expect(done.body.match.status).toBe('recovered');
    expect((await request(app).get(`/api/reports/${foundId}`)).body.report.status).toBe('recovered');
    expect((await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('other'))).status).toBe(409);
  });

  it('declining closes the private claim report and blocks re-claiming', async () => {
    const { verification } = (await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('owner'))).body;
    await request(app).post(`/api/verifications/${verification.id}/answers`).set('Authorization', as('owner')).send({ answers: { marks: 'no idea', case: 'blue' } });
    await request(app).post(`/api/verifications/${verification.id}/decision`).set('Authorization', as('finder')).send({ decision: 'decline' });
    expect((await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('owner'))).status).toBe(409);
    const mine = (await request(app).get('/api/me/reports').set('Authorization', as('owner'))).body.reports;
    expect(mine[0].status).toBe('closed');
    expect((await request(app).get(`/api/reports/${foundId}`)).body.report.status).toBe('open');
  });

  it('links an existing lost report of the same category instead of creating a new one', async () => {
    const lost = await request(app).post('/api/reports').set('Authorization', as('owner')).send({ type: 'lost', category: 'electronics', title: 'Scientific calculator', description: 'Grey Casio calculator, green cover', placeId: 'northfield-campus', zoneId: 'academic-b', timeFrom: iso(30), timeTo: iso(29) });
    const res = await request(app).post(`/api/reports/${foundId}/claim`).set('Authorization', as('owner'));
    const match = (await request(app).get(`/api/matches/${res.body.verification.matchId}`).set('Authorization', as('owner'))).body.match;
    expect(match.lostId).toBe(lost.body.report.id);
    // Either the AI lead already existed or a direct claim was made; both reuse the owner's own report.
  });
});
