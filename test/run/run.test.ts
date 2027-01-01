import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser } from "playwright";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { CaptureResult } from "../../src/capture/page.js";
import { solidPng, writePng } from "../../src/compare/image.js";
import { mergeConfig } from "../../src/config/merge.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { saveSnapshot } from "../../src/figma/snapshot.js";
import { runAll, selectChecks } from "../../src/run/run.js";
import { landingFrame } from "../helpers/fixtures.js";
import { landingPage } from "../helpers/landing-page.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-run-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const designPath = join(dir, "landing.json");
saveSnapshot(designPath, {
  version: 1,
  source: null,
  frame: { name: "Landing", width: 1280, height: 720 },
  nodes: normalizeFrame(landingFrame()),
});

const capture = vi.fn(
  async (url: string, _options?: unknown): Promise<CaptureResult> => ({
    url,
    finalUrl: url,
    title: "Landing",
    viewport: { width: 1280, height: 900 },
    screenshot: writePng(solidPng(1280, 900, [255, 255, 255])),
    elements: landingPage(),
    rootBox: { x: 0, y: 0, width: 1280, height: 900 },
    documentWidth: 1280,
    documentHeight: 900,
    truncated: false,
  }),
);

const config = mergeConfig({
  visual: { enabled: false },
  checks: [
    { name: "home", url: "http://localhost/", design: designPath },
    { name: "about", url: "http://localhost/about", design: designPath },
  ],
});

describe("selectChecks patterns", () => {
  const many = mergeConfig({
    checks: ["home-desktop", "home-mobile", "pricing-desktop"].map((name) => ({ name, url: "http://localhost/", design: "d.json" })),
  });
  const names = (list: Array<{ name: string }>) => list.map((c) => c.name);

  it("picks checks by pattern and leaves out skipped ones", () => {
    expect(names(selectChecks(many, ["home-*"]))).toEqual(["home-desktop", "home-mobile"]);
    expect(names(selectChecks(many, ["*-DESKTOP"]))).toEqual(["home-desktop", "pricing-desktop"]);
    expect(names(selectChecks(many, [], ["*-mobile"]))).toEqual(["home-desktop", "pricing-desktop"]);
    expect(names(selectChecks(many, ["home-*"], ["home-mobile"]))).toEqual(["home-desktop"]);
  });

  it("rejects a pattern or skip name that matches nothing", () => {
    expect(() => selectChecks(many, ["about-*"])).toThrow(/No check named "about-\*"/);
    expect(() => selectChecks(many, [], ["contact"])).toThrow(/No check named "contact"/);
    expect(() => selectChecks(many, ["home-*"], ["home-*"])).toThrow(/--skip leaves no checks to run/);
    expect(() => selectChecks(many, [], ["*"])).toThrow(/--skip leaves no checks to run/);
  });
});

describe("selectChecks", () => {
  it("filters by name and rejects unknown names", () => {
    expect(selectChecks(config, ["about"]).map((c) => c.name)).toEqual(["about"]);
    expect(selectChecks(config).length).toBe(2);
    expect(() => selectChecks(config, ["contact"])).toThrow(/No check named "contact"/);
    expect(() => selectChecks(config, ["abuot"])).toThrow(expect.objectContaining({ hint: 'Did you mean "about"? Known checks: home, about.' }));
  });
});

describe("runAll", () => {
  it("runs each check and totals them", async () => {
    const seen: string[] = [];
    const run = await runAll(config, { capture, onCheck: (r, i, n) => seen.push(`${i + 1}/${n} ${r.name}`) });
    expect(run.checks.map((c) => c.name)).toEqual(["home", "about"]);
    expect(run.totals.checks).toBe(2);
    expect(run.totals.failed).toBe(2);
    expect(run.tool.name).toBe("pixelcheck");
    expect(seen).toEqual(["1/2 home", "2/2 about"]);
  });

  it("closes a browser it launched, even after a failure", async () => {
    const close = vi.fn(async () => {});
    const launch = vi.fn(async () => ({ close }) as unknown as Browser);
    const failing = vi.fn(async () => {
      throw new Error("boom");
    });
    await expect(runAll(config, { capture: failing, launch })).rejects.toThrow("boom");
    expect(launch).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  });

  it("reports a check whose browser crashed and carries on with a new browser", async () => {
    let connected = true;
    const browsers: Array<{ id: number; close: () => Promise<void>; isConnected: () => boolean }> = [];
    const launch = vi.fn(async () => {
      const b = { id: browsers.length, close: vi.fn(async () => {}), isConnected: () => connected || b.id > 0 };
      browsers.push(b);
      return b as unknown as Browser;
    });
    const used: number[] = [];
    const crashing = vi.fn(async (url: string, options?: { browser?: { id: number } }) => {
      used.push(options?.browser?.id ?? -1);
      if (url.endsWith("/huge")) {
        connected = false;
        throw new Error("Target page, context or browser has been closed");
      }
      return capture(url);
    });
    const three = mergeConfig({
      visual: { enabled: false },
      checks: ["home", "huge", "about"].map((name) => ({ name, url: `http://localhost:3000/${name}`, design: designPath })),
    });
    const run = await runAll(three, { capture: crashing as never, launch });
    expect(run.checks.map((c) => Boolean(c.error))).toEqual([false, true, false]);
    expect(run.checks[1]?.error?.message).toContain("The browser closed while this page was being checked");
    expect(used).toEqual([0, 0, 1]);
    expect(launch).toHaveBeenCalledTimes(2);
    expect(browsers[1]?.close).toHaveBeenCalledOnce();
  });

  it("starts one browser for each engine the checks ask for", async () => {
    const launch = vi.fn(async (engine?: string) => ({ engine, close: vi.fn(async () => {}) }) as unknown as Browser);
    const seen: string[] = [];
    const capturing = vi.fn(async (url: string, options?: { browser?: { engine: string } }) => {
      seen.push(`${url.split("/").pop()}:${options?.browser?.engine}`);
      return capture(url);
    });
    const mixed = mergeConfig({
      visual: { enabled: false },
      checks: [
        { name: "home", url: "http://localhost:3000/home", design: designPath },
        { name: "safari", url: "http://localhost:3000/safari", design: designPath, browser: "webkit" },
        { name: "about", url: "http://localhost:3000/about", design: designPath },
      ],
    });
    await runAll(mixed, { capture: capturing as never, launch });
    expect(seen).toEqual(["home:chromium", "safari:webkit", "about:chromium"]);
    expect(launch.mock.calls.map((c) => c[0])).toEqual(["chromium", "webkit"]);
  });

  it("fails each check that needs a browser that cannot start, once", async () => {
    const { CaptureError } = await import("../../src/errors.js");
    const launch = vi.fn(async () => {
      throw new CaptureError("WebKit for Playwright is not installed.", "Run: npx playwright install webkit");
    });
    const two = mergeConfig({
      visual: { enabled: false },
      checks: ["a", "b"].map((name) => ({ name, url: `http://localhost:3000/${name}`, design: designPath, browser: "webkit" as const })),
    });
    const run = await runAll(two, { capture, launch });
    expect(run.checks.map((c) => c.error?.message)).toEqual(["WebKit for Playwright is not installed.", "WebKit for Playwright is not installed."]);
    expect(launch).toHaveBeenCalledOnce();
  });

  it("keeps going when one page cannot be loaded", async () => {
    const { CaptureError } = await import("../../src/errors.js");
    const flaky = vi.fn(async (url: string, options?: unknown) => {
      if (url.endsWith("/about")) throw new CaptureError("http://qa:pw@localhost/about answered with HTTP 502.", "Check the URL.");
      return capture(url, options);
    });
    const run = await runAll(config, { capture: flaky });
    expect(run.checks.map((c) => c.name)).toEqual(["home", "about"]);
    expect(run.checks[1]?.error).toEqual({ message: "http://qa:***@localhost/about answered with HTTP 502.", hint: "Check the URL." });
    expect(run.totals).toMatchObject({ checks: 2, failed: 2, notRun: 1 });
  });

  it("still stops on a settings problem", async () => {
    const { ConfigError } = await import("../../src/errors.js");
    const bad = vi.fn(async () => {
      throw new ConfigError("no token");
    });
    await expect(runAll(config, { capture: bad })).rejects.toThrow("no token");
  });

  it("runs several checks at once and keeps their order", async () => {
    let running = 0;
    let peak = 0;
    const slow = vi.fn(async (url: string, options?: unknown) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, url.endsWith("/about") ? 5 : 30));
      running--;
      return capture(url, options);
    });
    const many = mergeConfig({
      visual: { enabled: false },
      checks: ["a", "b", "c", "d", "e"].map((name) => ({ name, url: `http://localhost/${name === "b" ? "about" : name}`, design: designPath })),
    });
    const run = await runAll(many, { capture: slow, concurrency: 2 });
    expect(run.checks.map((c) => c.name)).toEqual(["a", "b", "c", "d", "e"]);
    expect(peak).toBe(2);
  });

  it("fetches a Figma frame once when several checks use it", async () => {
    const snapshot = { version: 1, source: null, frame: { name: "Landing", width: 1280, height: 720 }, nodes: normalizeFrame(landingFrame()) };
    const fetchDesign = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return structuredClone(snapshot);
    });
    const link = "https://www.figma.com/design/AbC123/Site?node-id=1-2";
    const shared = mergeConfig({
      visual: { enabled: false },
      checks: [
        { name: "hero", url: "http://localhost/", figma: link, root: "#hero" },
        { name: "pricing", url: "http://localhost/", figma: link, root: "#pricing" },
        { name: "other", url: "http://localhost/", figma: "https://www.figma.com/design/AbC123/Site?node-id=9-9" },
      ],
    });
    const run = await runAll(shared, { capture, token: "t", fetchDesign, concurrency: 3 });
    expect(run.totals.notRun).toBe(0);
    expect(fetchDesign).toHaveBeenCalledTimes(2);
  });

  it("fetches the frames of later checks while earlier pages are captured", async () => {
    const snapshot = { version: 1, source: null, frame: { name: "Landing", width: 1280, height: 720 }, nodes: normalizeFrame(landingFrame()) };
    const started: string[] = [];
    const fetchDesign = vi.fn(async (url: string) => {
      started.push(url);
      await new Promise((r) => setTimeout(r, 5));
      return structuredClone(snapshot);
    });
    const frame = (n: number) => `https://www.figma.com/design/AbC123/Site?node-id=${n}-1`;
    const seenAtFirstCapture: number[] = [];
    const slowCapture = vi.fn(async (url: string, o?: unknown) => {
      if (seenAtFirstCapture.length === 0) seenAtFirstCapture.push(started.length);
      return capture(url, o);
    });
    const four = mergeConfig({ visual: { enabled: false }, checks: [1, 2, 3, 4].map((n) => ({ name: `p${n}`, url: "http://localhost/", figma: frame(n) })) });
    const run = await runAll(four, { capture: slowCapture, token: "t", fetchDesign });
    expect(run.totals.notRun).toBe(0);
    expect(fetchDesign).toHaveBeenCalledTimes(4);
    // With one check at a time, the first capture already finds up to three frames on their way
    expect(seenAtFirstCapture[0]).toBeGreaterThanOrEqual(3);
  });

  it("stops starting checks when the signal aborts and reports the finished ones", async () => {
    const controller = new AbortController();
    const run = await runAll(config, {
      capture,
      signal: controller.signal,
      onCheck: () => controller.abort(),
    });
    expect(run.checks.map((c) => c.name)).toEqual(["home"]);
    expect(run.stopped).toEqual({ planned: 2 });
    expect(run.totals.checks).toBe(1);
  });

  it("refuses an empty run", async () => {
    await expect(runAll(mergeConfig(), { capture })).rejects.toThrow(/no checks/);
  });
});
