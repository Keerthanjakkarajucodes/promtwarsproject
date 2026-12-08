import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { CollectionName, Collections, Store } from './store.js';

function parseServiceAccount(raw: string): Record<string, string> {
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  return JSON.parse(text) as Record<string, string>;
}

export class FirestoreStore implements Store {
  readonly kind = 'firestore' as const;
  private db: Firestore;

  constructor(serviceAccountRaw: string) {
    const sa = parseServiceAccount(serviceAccountRaw);
    const app = getApps()[0] ?? initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }) });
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
