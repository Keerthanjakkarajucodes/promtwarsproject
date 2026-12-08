import { describe, expect, it } from 'vitest';
import type { AgentEvent, Notification } from '../src/domain/types.js';
import { MemoryStore } from '../src/store/memoryStore.js';
import { matchesIndex } from '../src/store/store.js';

const note = (id: string, userId: string, read = false) => ({ id, userId, read, type: 'match', title: 't', body: 'b', createdAt: '' }) as unknown as Notification;

describe('store index filters', () => {
  it('matches equality and array-contains filters', () => {
    expect(matchesIndex({ userId: 'a' }, { field: 'userId', op: '==', value: 'a' })).toBe(true);
    expect(matchesIndex({ userId: 'b' }, { field: 'userId', op: '==', value: 'a' })).toBe(false);
    expect(matchesIndex({ ids: ['x', 'y'] }, { field: 'ids', op: 'array-contains', value: 'y' })).toBe(true);
    expect(matchesIndex({ ids: 'y' }, { field: 'ids', op: 'array-contains', value: 'y' })).toBe(false);
    expect(matchesIndex({ any: 1 })).toBe(true);
  });

  it('combines the indexed filter with an in-process predicate and returns copies', async () => {
    const store = new MemoryStore();
    await store.put('notifications', note('n1', 'u1'));
    await store.put('notifications', note('n2', 'u1', true));
    await store.put('notifications', note('n3', 'u2'));
    const unread = await store.list('notifications', (n) => !n.read, { field: 'userId', op: '==', value: 'u1' });
    expect(unread.map((n) => n.id)).toEqual(['n1']);
    unread[0].read = true;
    expect((await store.get('notifications', 'n1'))?.read).toBe(false);
  });

  it('finds agent events for a report with array-contains', async () => {
    const store = new MemoryStore();
    await store.put('events', { id: 'e1', reportIds: ['r1', 'r2'] } as unknown as AgentEvent);
    await store.put('events', { id: 'e2', reportIds: ['r3'] } as unknown as AgentEvent);
    const events = await store.list('events', undefined, { field: 'reportIds', op: 'array-contains', value: 'r2' });
    expect(events.map((e) => e.id)).toEqual(['e1']);
  });
});
