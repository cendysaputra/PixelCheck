import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright";
import { PNG } from "pngjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../../src/capture/browser.js";
import { buildRunReport } from "../../src/report/totals.js";
import { toHtml } from "../../src/report/html.js";
import { hasChromium } from "../helpers/browser.js";
import { sampleCheck } from "../helpers/report.js";

// The HTML report's script runs in the reader's browser; these tests drive it there
describe.skipIf(!hasChromium())("HTML report in the browser (Chromium)", () => {
  let browser: Browser;
  let page: Page;
  let dir = "";
  const errors: string[] = [];

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-"));
    const file = join(dir, "index.html");
    const png = (shade: number) => {
      const img = new PNG({ width: 1280, height: 720 });
      img.data.fill(shade);
      return PNG.sync.write(img);
    };
    writeFileSync(file, toHtml(buildRunReport([sampleCheck({ images: { page: png(240), design: png(200) } })], "error", "0.1.0")));
    browser = await launchBrowser();
    page = await browser.newPage();
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(pathToFileURL(file).href);
  });

  afterAll(async () => {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const visibleRows = () => page.locator("tr.issue:visible").count();

  it("runs without script errors", () => {
    expect(errors).toEqual([]);
  });

  it("filters the issues by severity", async () => {
    expect(await visibleRows()).toBe(3);
    await page.locator('.filters button[data-filter="error"]').click();
    expect(await visibleRows()).toBe(1);
    await page.locator('.filters button[data-filter="all"]').click();
    expect(await visibleRows()).toBe(3);
  });

  it("steps through the issues with the arrow keys", async () => {
    const rows = page.locator("tr.issue");
    await rows.nth(0).focus();
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => rows.nth(1).evaluate((r) => r === document.activeElement && r.classList.contains("active"))).toBe(true);
    await page.keyboard.press("k");
    await expect.poll(() => rows.nth(0).evaluate((r) => r.classList.contains("active"))).toBe(true);
  });

  it("builds the swipe view and the close-up from the screenshots", async () => {
    await page.locator('.tabs button[data-view="swipe"]').click();
    await expect.poll(() => page.locator(".swipe img").count()).toBe(2);
    await page.locator('.tabs button[data-view="page"]').click();
    await page.locator("tr.issue").first().click();
    await expect.poll(() => page.locator(".zoom").isVisible()).toBe(true);
  });

  it("opens the issue of a marked area clicked on the screenshot", async () => {
    await page.locator('.box[data-issue="1"]').click();
    await expect.poll(() => page.locator('tr.issue[data-issue="1"]').evaluate((r) => r.classList.contains("active"))).toBe(true);
  });
});
