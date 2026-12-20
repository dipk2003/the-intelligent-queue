import { getStore } from "../lib/runtime-store";
async function main() {
  const store = await getStore();
  try {
    console.log(
      `Database ready: ${(await store.snapshot()).visits.length} fictional visits. Existing data is preserved.`,
    );
  } finally {
    await store.close();
  }
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
