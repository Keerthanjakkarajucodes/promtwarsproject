import { matchesIndex, type CollectionName, type Collections, type IndexFilter, type Store } from './store.js';

export class MemoryStore implements Store {
  readonly kind = 'memory' as const;
  private data = new Map<CollectionName, Map<string, unknown>>();

  private col(name: CollectionName): Map<string, unknown> {
    let m = this.data.get(name);
    if (!m) {
      m = new Map();
      this.data.set(name, m);
    }
    return m;
  }

  async get<K extends CollectionName>(col: K, id: string) {
    const doc = this.col(col).get(id);
    return doc ? (structuredClone(doc) as Collections[K]) : undefined;
  }

  async put<K extends CollectionName>(col: K, doc: Collections[K]) {
    this.col(col).set((doc as { id: string }).id, structuredClone(doc));
  }

  async list<K extends CollectionName>(col: K, where?: (doc: Collections[K]) => boolean, index?: IndexFilter<Collections[K]>) {
    // Filter before cloning so only matching documents are copied.
    const out: Collections[K][] = [];
    for (const raw of this.col(col).values()) {
      const doc = raw as Collections[K];
      if (matchesIndex(doc, index) && (!where || where(doc))) out.push(structuredClone(doc));
    }
    return out;
  }

  async remove<K extends CollectionName>(col: K, id: string) {
    this.col(col).delete(id);
  }
}
