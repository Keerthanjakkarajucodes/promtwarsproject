import type { AgentEvent, Match, Notification, PrivateDetails, Report, StoredImage, Verification } from '../domain/types.js';

export interface Collections {
  reports: Report;
  privateDetails: PrivateDetails;
  matches: Match;
  verifications: Verification;
  notifications: Notification;
  events: AgentEvent;
  images: StoredImage;
}
export type CollectionName = keyof Collections;

/**
 * An indexed filter that the backing database can evaluate server-side
 * (Firestore `where`), so only matching documents are read and transferred.
 */
export type IndexFilter<T> =
  | { field: keyof T & string; op: '=='; value: string | number | boolean }
  | { field: keyof T & string; op: 'array-contains'; value: string };

/** Returns true when a document satisfies an index filter (used by the in-memory store and tests). */
export function matchesIndex<T>(doc: T, filter?: IndexFilter<T>): boolean {
  if (!filter) return true;
  const v = (doc as Record<string, unknown>)[filter.field];
  return filter.op === '==' ? v === filter.value : Array.isArray(v) && v.includes(filter.value);
}

/**
 * Minimal document store. `list()` narrows by an optional indexed filter in the database first,
 * then applies an optional in-process predicate for conditions Firestore cannot express cheaply.
 */
export interface Store {
  readonly kind: 'memory' | 'firestore';
  get<K extends CollectionName>(col: K, id: string): Promise<Collections[K] | undefined>;
  put<K extends CollectionName>(col: K, doc: Collections[K]): Promise<void>;
  list<K extends CollectionName>(col: K, where?: (doc: Collections[K]) => boolean, index?: IndexFilter<Collections[K]>): Promise<Collections[K][]>;
  remove<K extends CollectionName>(col: K, id: string): Promise<void>;
}
