import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFileSync, mkdirSync } from "node:fs";
test("reception: check-in, urgent compatible call, pause, completion, reopen and refresh persistence", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Reception" }),
  ).toBeVisible();
  await expect(page.getByText("IQ-104", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Check in patient" }).click();
  await page.getByLabel("Patient token", { exact: true }).fill("E2E-001");
  await page.getByLabel("Required service").selectOption("ecg");
  await page.getByRole("button", { name: "Add to queue" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByText("E2E-001", { exact: true })).toBeVisible();
  const station = page.getByRole("article", { name: "Station 01" });
  await station.getByRole("button", { name: "Call next" }).click();
  await expect(station.getByText("IQ-104", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("urgency");
  await station.getByRole("button", { name: "Pause Station 01" }).click();
  await station.getByRole("button", { name: "Complete" }).click();
  await expect(
    station.getByRole("button", { name: "Call next" }),
  ).toBeDisabled();
  await page.reload();
  await expect(station.getByText("Paused", { exact: true })).toBeVisible();
  await expect(page.getByText("E2E-001", { exact: true })).toBeVisible();
  await station.getByRole("button", { name: "Reopen Station 01" }).click();
  await station.getByRole("button", { name: "Call next" }).click();
  await expect(station.getByText("IQ-101", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("long-wait protection");
  await page.getByRole("button", { name: "Completed", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Completed visits/ }),
  ).toBeVisible();
  await expect(page.getByText("IQ-104", { exact: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
test("search, service filter, modal focus and queue rules work", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Waiting queue/ }),
  ).toBeVisible();
  await page.getByRole("searchbox").fill("nothingmatches");
  await expect(page.getByText("No matching visits")).toBeVisible();
  await page.getByRole("searchbox").fill("");
  await page.getByLabel("Filter by service").selectOption("consult");
  await expect(page.getByText("IQ-105", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Read queue priority rules" }).click();
  await expect(
    page.getByRole("heading", { name: "Fairness you can explain" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Check in patient" }).click();
  await expect(page.getByLabel("Patient token", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("served visits keep their priority and waiting time from the call", async ({
  page,
  request,
}) => {
  const snapshot = await (await request.get("/api/queue")).json();
  const visit = snapshot.visits.find(
    (v: { token: string }) => v.token === "IQ-108",
  );
  visit.eligibleAt = visit.startedAt - 11 * 60_000;
  snapshot.now = visit.startedAt + 61 * 60_000;
  await page.route("**/api/queue", (route) =>
    route.fulfill({ json: snapshot }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "In service", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: "IQ-108" });
  await expect(row).toContainText("Walk-in / late");
  await expect(row).toContainText("11 min");
  await expect(row).not.toContainText("Long wait");
});

test("API rejects invalid bodies, cross-origin actions, and duplicate token", async ({
  request,
}) => {
  const invalid = await request.post("/api/queue", {
    data: { action: "check_in", visit: { token: "<script>" } },
  });
  expect(invalid.status()).toBe(400);
  const cross = await request.post("/api/queue", {
    headers: { Origin: "https://other.example" },
    data: { action: "complete", visitId: 1 },
  });
  expect(cross.status()).toBe(403);
  const payload = {
    action: "check_in",
    visit: { token: "DUP-001", serviceId: "ecg", type: "walk_in" },
  };
  expect((await request.post("/api/queue", { data: payload })).status()).toBe(
    200,
  );
  const duplicate = await request.post("/api/queue", { data: payload });
  expect(duplicate.status()).toBe(409);
});
test("simultaneous HTTP calls cannot double-book a station", async ({
  request,
}) => {
  let snapshot = await (await request.get("/api/queue")).json();
  const st = snapshot.stations.find((s: { id: string }) => s.id === "s3");
  await request.post("/api/queue", {
    data: {
      action: "set_paused",
      stationId: "s3",
      version: st.version,
      paused: false,
    },
  });
  snapshot = await (await request.get("/api/queue")).json();
  const version = snapshot.stations.find(
    (s: { id: string }) => s.id === "s3",
  ).version;
  const results = await Promise.all(
    [1, 2].map(() =>
      request.post("/api/queue", {
        data: { action: "call_next", stationId: "s3", version },
      }),
    ),
  );
  expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
});
test("reception and check-in have no serious accessibility violations", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Waiting queue/ }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  mkdirSync("artifacts", { recursive: true });
  writeFileSync(
    "artifacts/accessibility.json",
    JSON.stringify(results.violations, null, 2),
  );
  expect(
    results.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  await page.getByRole("button", { name: "Check in patient" }).click();
  const modal = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  writeFileSync(
    "artifacts/accessibility-modal.json",
    JSON.stringify(modal.violations, null, 2),
  );
  expect(
    modal.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
});
for (const width of [320, 768, 1024, 1440])
  test(`layout fits ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Waiting queue/ }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `artifacts/reception-${width}.png`,
      fullPage: true,
    });
  });
