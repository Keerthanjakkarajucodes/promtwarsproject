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

/** Minimal document store. Data sets are small (a campus), so list() loads a collection and filters in memory. */
export interface Store {
  readonly kind: 'memory' | 'firestore';
  get<K extends CollectionName>(col: K, id: string): Promise<Collections[K] | undefined>;
  put<K extends CollectionName>(col: K, doc: Collections[K]): Promise<void>;
  list<K extends CollectionName>(col: K, where?: (doc: Collections[K]) => boolean): Promise<Collections[K][]>;
  remove<K extends CollectionName>(col: K, id: string): Promise<void>;
}
