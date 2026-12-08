import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { adminApp } from '../firebase.js';
import type { CollectionName, Collections, Store } from './store.js';

export class FirestoreStore implements Store {
  readonly kind = 'firestore' as const;
  private db: Firestore;

  constructor(serviceAccountRaw: string) {
    const app = adminApp(serviceAccountRaw);
    if (!app) throw new Error('No Firebase service account');
    this.db = getFirestore(app);
    this.db.settings({ ignoreUndefinedProperties: true });
  }

  async get<K extends CollectionName>(col: K, id: string) {
    const snap = await this.db.collection(col).doc(id).get();
    return snap.exists ? (snap.data() as Collections[K]) : undefined;
  }

  async put<K extends CollectionName>(col: K, doc: Collections[K]) {
    await this.db.collection(col).doc((doc as { id: string }).id).set(doc as FirebaseFirestore.DocumentData);
  }

  async list<K extends CollectionName>(col: K, where?: (doc: Collections[K]) => boolean) {
    const snap = await this.db.collection(col).get();
    const all = snap.docs.map((d) => d.data() as Collections[K]);
    return where ? all.filter(where) : all;
  }

  async remove<K extends CollectionName>(col: K, id: string) {
    await this.db.collection(col).doc(id).delete();
  }
}
