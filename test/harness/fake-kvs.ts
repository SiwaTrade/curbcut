// Stand-in for @forge/kvs in the offline harness.
const store = new Map<string, unknown>();

export const kvs = {
  async get<T>(key: string): Promise<T | undefined> {
    return store.has(key) ? (JSON.parse(JSON.stringify(store.get(key))) as T) : undefined;
  },
  async set<T>(key: string, value: T): Promise<void> {
    if (key.length > 500) throw new Error('KVS key too long');
    store.set(key, JSON.parse(JSON.stringify(value)));
  },
  async delete(key: string): Promise<void> {
    store.delete(key);
  },
};

export default kvs;
