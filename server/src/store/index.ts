import { config } from '../config.js';
import { FirestoreStore } from './firestoreStore.js';
import { MemoryStore } from './memoryStore.js';
import type { Store } from './store.js';

export function createStore(): Store {
  if (config.firebaseServiceAccount) {
    try {
      return new FirestoreStore(config.firebaseServiceAccount);
    } catch {
      console.warn('[store] Firestore credentials invalid; using in-memory store');
    }
  }
  return new MemoryStore();
}
export type { Store };
