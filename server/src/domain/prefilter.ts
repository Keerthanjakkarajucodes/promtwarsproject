import type { Category, Report } from './types.js';
import { zoneDistance } from './zones.js';

const RELATED: Partial<Record<Category, Category[]>> = {
  phone: ['electronics'],
  laptop: ['electronics', 'bag'],
  electronics: ['phone', 'laptop', 'accessory'],
  wallet: ['id_card', 'accessory'],
  id_card: ['wallet'],
  accessory: ['electronics', 'wallet'],
  bag: ['laptop'],
};

const DAY = 86_400_000;
export const MAX_CANDIDATES = 5;
const MAX_ZONE_DISTANCE = 450;

/** Demo personas and real people are kept apart: their reports are never matched with each other. */
export const realmOf = (ownerId: string) => (ownerId.startsWith('u_demo_') ? 'demo' : 'live');

export function categoriesCompatible(a: Category, b: Category): boolean {
  return a === b || (RELATED[a]?.includes(b) ?? false) || a === 'other' || b === 'other';
}

/**
 * Stage 1 of matching: cheap deterministic filtering so only plausible pairs reach Gemini.
 * Returns opposite-type, open reports ordered by a simple closeness heuristic.
 */
export function prefilter(subject: Report, pool: Report[], limit = MAX_CANDIDATES): Report[] {
  const opposite = subject.type === 'lost' ? 'found' : 'lost';
  const lost = (r: Report) => (subject.type === 'lost' ? subject : r);
  const found = (r: Report) => (subject.type === 'found' ? subject : r);

  return pool
    .filter((r) => r.id !== subject.id && r.type === opposite && !r.claimOnly)
    .filter((r) => r.status !== 'recovered' && r.status !== 'closed')
    .filter((r) => r.ownerId !== subject.ownerId)
    .filter((r) => realmOf(r.ownerId) === realmOf(subject.ownerId))
    .filter((r) => categoriesCompatible(subject.category, r.category))
    .filter((r) => {
      const foundEnd = Date.parse(found(r).timeTo);
      const lostStart = Date.parse(lost(r).timeFrom);
      const lostEnd = Date.parse(lost(r).timeTo);
      return foundEnd >= lostStart - 3_600_000 && Date.parse(found(r).timeFrom) - lostEnd <= 3 * DAY;
    })
    .filter((r) => zoneDistance(subject.zoneId, r.zoneId) <= MAX_ZONE_DISTANCE)
    .map((r) => ({ r, rank: (r.category === subject.category ? 0 : 1000) + zoneDistance(subject.zoneId, r.zoneId) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((x) => x.r);
}
