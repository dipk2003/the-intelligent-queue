import { QueueStore } from "../lib/store";
const store = new QueueStore();
store.seed();
console.log(
  `Database ready: ${store.snapshot().visits.length} fictional visits. Existing data is preserved.`,
);
store.close();
