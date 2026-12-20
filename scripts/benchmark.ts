import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir, cpus, platform, release, totalmem } from "node:os";
import { once } from "node:events";
import { performance } from "node:perf_hooks";
import { QueueStore } from "../lib/store";
async function main() {
  const dir = mkdtempSync(join(tmpdir(), "iq-benchmark-")),
    path = join(dir, "queue.db");
  const store = new QueueStore(path);
  store.seed();
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3200",
    ],
    { env: { ...process.env, DATABASE_PATH: path }, stdio: "ignore" },
  );
  const base = "http://127.0.0.1:3200";
  const results: object[] = [];
  try {
    let up = false;
    for (let i = 0; i < 150; i++) {
      try {
        if ((await fetch(`${base}/api/health`)).ok) {
          up = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!up) throw new Error("Benchmark server did not start.");
    for (const size of [50, 500]) {
      store.db.exec(
        "BEGIN IMMEDIATE; DELETE FROM queue_events; DELETE FROM visits;",
      );
      const insert = store.db.prepare(
        "INSERT INTO visits(token,service_id,type,checked_in_at,eligible_at,urgent,status) VALUES(?,'blood','walk_in',?,?,0,'waiting')",
      );
      for (let i = 0; i < size; i++) {
        const at = Date.now() - (i + 1) * 60000;
        insert.run(`BENCH-${i}`, at, at);
      }
      store.db.exec("COMMIT");
      const durations: number[] = [];
      let errors = 0;
      for (let run = 0; run < 110; run++) {
        // Restore all candidates outside the timed request, preserving N successful candidates.
        store.db.exec(
          "BEGIN IMMEDIATE; UPDATE visits SET status='waiting',station_id=NULL,started_at=NULL,completed_at=NULL; DELETE FROM queue_events; COMMIT;",
        );
        const version = Number(
          store.db.prepare("SELECT version FROM stations WHERE id='s1'").get()!
            .version,
        );
        const start = performance.now();
        const response = await fetch(`${base}/api/queue`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "call_next",
            stationId: "s1",
            version,
          }),
        });
        const body = await response.json();
        const elapsed = performance.now() - start;
        if (!response.ok || !body.result?.visit) errors++;
        if (run >= 10) durations.push(elapsed);
      }
      durations.sort((a, b) => a - b);
      results.push({
        waitingVisits: size,
        warmupRequests: 10,
        measuredRequests: 100,
        p50Ms: +durations[49].toFixed(2),
        p95Ms: +durations[94].toFixed(2),
        errors,
      });
    }
    const report = {
      measuredAt: new Date().toISOString(),
      scope:
        "Local production HTTP POST /api/queue Call Next, including response body transfer and JSON parsing; not browser click-to-screen or hosted latency.",
      machine: {
        cpu: cpus()[0].model,
        logicalCpus: cpus().length,
        memoryGiB: +(totalmem() / 1024 ** 3).toFixed(1),
        os: `${platform()} ${release()}`,
        node: process.version,
      },
      results,
    };
    mkdirSync("docs", { recursive: true });
    writeFileSync(
      "docs/benchmark.json",
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    server.kill();
    await once(server, "exit").catch(() => {});
    store.close();
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
