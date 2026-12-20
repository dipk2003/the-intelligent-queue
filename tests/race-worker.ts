import { QueueStore, QueueError } from "../lib/store";
const store = new QueueStore(process.argv[2], () => Number(process.argv[5]));
process.send?.("ready");
process.on("message", () => {
  try {
    const result = store.callNext(process.argv[3], Number(process.argv[4]));
    process.send?.({ ok: true, visitId: result.visit?.id ?? null });
  } catch (e) {
    process.send?.({
      ok: false,
      status: e instanceof QueueError ? e.status : 500,
    });
  } finally {
    store.close();
    process.disconnect?.();
  }
});
