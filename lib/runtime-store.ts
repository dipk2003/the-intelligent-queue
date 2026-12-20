import type { QueueStore } from "./store";
import type { PostgresStore } from "./postgres-store";
type RuntimeStore = QueueStore | PostgresStore;
const globalStore = globalThis as unknown as {
  queueStorePromise?: Promise<RuntimeStore>;
};

export function getStore(): Promise<RuntimeStore> {
  if (!globalStore.queueStorePromise) {
    globalStore.queueStorePromise = (async () => {
      if (process.env.DATABASE_URL) {
        const { PostgresStore } = await import("./postgres-store");
        const store = new PostgresStore();
        try {
          await store.initialize();
          return store;
        } catch (error) {
          await store.close().catch(() => {});
          throw error;
        }
      }
      const { QueueStore } = await import("./store");
      const store = new QueueStore();
      store.seed();
      return store;
    })().catch((error) => {
      globalStore.queueStorePromise = undefined;
      throw error;
    });
  }
  return globalStore.queueStorePromise;
}
