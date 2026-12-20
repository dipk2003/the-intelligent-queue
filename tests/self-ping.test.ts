import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { createSelfPinger } from "../lib/self-ping";

async function listen(handler: RequestListener) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

async function eventually(check: () => boolean) {
  const deadline = Date.now() + 10_000;
  while (!check()) {
    assert.ok(Date.now() < deadline, "Self-ping did not recover in time");
    await delay(20);
  }
}

test("self-ping recovers from HTTP and non-JSON failures, and stops scheduling", async () => {
  const requests: { method?: string; url?: string; marker?: string }[] = [];
  const server = await listen((request, response) => {
    requests.push({
      method: request.method,
      url: request.url,
      marker: request.headers["x-queue-self-ping"] as string | undefined,
    });
    if (requests.length === 1) {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end('{"status":"unavailable"}');
    } else if (requests.length === 2) {
      response.end("<html>Starting service</html>");
    } else {
      response.setHeader("Content-Type", "application/json");
      response.end('{"status":"ok"}');
    }
  });
  const pinger = createSelfPinger(server.origin, {
    initialDelayMs: 0,
    intervalMs: 20,
    timeoutMs: 1000,
  });
  try {
    await eventually(() => pinger.snapshot().successes > 0);
    pinger.stop();
    const snapshot = pinger.snapshot();
    assert.ok(snapshot.attempts >= 3);
    assert.ok(snapshot.lastSuccessAt);
    assert.equal(snapshot.lastHttpStatus, 200);
    assert.equal(snapshot.enabled, false);
    assert.ok(
      requests.every(
        (r) => r.method === "GET" && r.url === "/api/ping" && r.marker === "1",
      ),
    );
    const count = requests.length;
    await delay(100);
    assert.equal(requests.length, count);
  } finally {
    pinger.stop();
    await server.close();
  }
});

test("an unresponsive self-ping times out and the next request still succeeds", async () => {
  let requests = 0;
  const server = await listen((_request, response) => {
    requests++;
    if (requests === 1) return;
    response.setHeader("Content-Type", "application/json");
    response.end('{"status":"ok"}');
  });
  const pinger = createSelfPinger(server.origin, {
    initialDelayMs: 0,
    intervalMs: 20,
    timeoutMs: 100,
  });
  try {
    await eventually(() => pinger.snapshot().successes > 0);
    assert.ok(pinger.snapshot().attempts >= 2);
    assert.equal(pinger.snapshot().lastHttpStatus, 200);
  } finally {
    pinger.stop();
    await server.close();
  }
});
