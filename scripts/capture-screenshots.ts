import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

async function main() {
  const directory = mkdtempSync(join(tmpdir(), "queue-screenshots-"));
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3101",
    ],
    {
      env: { ...process.env, DATABASE_PATH: join(directory, "demo.db") },
      stdio: "ignore",
    },
  );
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        if ((await fetch("http://127.0.0.1:3101/api/health")).ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!ready)
      throw new Error(
        "Screenshot server did not start. Run npm run build first.",
      );
    mkdirSync("docs/images", { recursive: true });
    browser = await chromium.launch({ channel: "chrome" });
    // Reduced motion provides the actual settled layout without timing a screenshot mid-intro.
    const desktop = await browser.newContext({
      viewport: { width: 1600, height: 1100 },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    const page = await desktop.newPage();
    await page.goto("http://127.0.0.1:3101");
    await expect(
      page.getByRole("heading", { name: /Waiting queue/ }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: "docs/images/reception-desktop.png",
      fullPage: true,
    });
    await page.getByRole("button", { name: "Check in patient" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.screenshot({ path: "docs/images/check-in.png" });
    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    const phone = await mobile.newPage();
    await phone.goto("http://127.0.0.1:3101");
    await expect(
      phone.getByRole("heading", { name: /Waiting queue/ }),
    ).toBeVisible();
    await phone.evaluate(() => document.fonts.ready);
    await phone.screenshot({ path: "docs/images/reception-mobile.png" });
    console.log("Captured actual application screenshots in docs/images.");
  } finally {
    await browser?.close();
    const stopped = once(server, "exit");
    server.kill();
    await stopped.catch(() => {});
    rmSync(directory, {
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
