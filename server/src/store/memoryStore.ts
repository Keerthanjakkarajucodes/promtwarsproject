import type { CollectionName, Collections, Store } from './store.js';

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

  async list<K extends CollectionName>(col: K, where?: (doc: Collections[K]) => boolean) {
    const all = [...this.col(col).values()].map((d) => structuredClone(d) as Collections[K]);
    return where ? all.filter(where) : all;
  }

  async remove<K extends CollectionName>(col: K, id: string) {
    this.col(col).delete(id);
  }
}
