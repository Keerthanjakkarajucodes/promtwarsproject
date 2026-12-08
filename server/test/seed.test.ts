import { describe, expect, it } from 'vitest';
import { createApp } from '../src/createApp.js';
import { DEMO_HINTS, seedIfEmpty } from '../src/seed.js';
import { MemoryStore } from '../src/store/memoryStore.js';

describe('demo seed data', () => {
  it('seeds labelled fictional reports across campus, event and public-venue places once', async () => {
    const store = new MemoryStore();
    const { service } = createApp(store);
    expect(await seedIfEmpty(store, service)).toBe(true);
    const reports = await store.list('reports');
    expect(reports.length).toBeGreaterThan(10);
    expect(reports.every((r) => r.demo)).toBe(true);
    const places = new Set(reports.map((r) => r.placeId ?? 'northfield-campus'));
    expect(places).toEqual(new Set(['northfield-campus', 'riverside-fest', 'lakeside-park']));
    expect(Object.keys(DEMO_HINTS).length).toBeGreaterThan(0);

    // Running again is a no-op for reports, so restarts never duplicate data.
    expect(await seedIfEmpty(store, service)).toBe(false);
    expect((await store.list('reports')).length).toBe(reports.length);
  });

  it('includes a declined claim so judges can see the safe "not the owner" path', async () => {
    const store = new MemoryStore();
    const { service } = createApp(store);
    await seedIfEmpty(store, service);
    const verifications = await store.list('verifications');
    expect(verifications.some((v) => v.status === 'declined')).toBe(true);
  });
});
