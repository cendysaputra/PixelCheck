import { describe, expect, it, vi } from "vitest";
import { CaptureError } from "../../src/errors.js";
import type { CaptureResult } from "../../src/capture/page.js";
import { solidPng, writePng } from "../../src/compare/image.js";
import { mergeConfig } from "../../src/config/merge.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import type { DesignSnapshot } from "../../src/figma/snapshot.js";
import { looksLikeLogin, runCheck, sidewaysScroll } from "../../src/run/check.js";
import { createLogger } from "../../src/util/logger.js";
import { landingFrame } from "../helpers/fixtures.js";
import { landingPage } from "../helpers/landing-page.js";
import { element } from "../helpers/page.js";

function fakeCapture(width = 1280, screenshot = writePng(solidPng(1280, 900, [255, 255, 255]))) {
  return vi.fn(async (url: string, _options?: unknown): Promise<CaptureResult> => ({
    url,
    finalUrl: url,
    title: "Landing",
    viewport: { width, height: 900 },
    screenshot,
    elements: landingPage(),
    rootBox: { x: 0, y: 0, width, height: 900 },
    documentWidth: width,
    documentHeight: 900,
    truncated: false,
  }));
}

function design(image?: Buffer): DesignSnapshot {
  return {
    version: 1,
    source: { fileKey: "AbC123", nodeId: "1:2", fetchedAt: "2026-12-08T00:00:00.000Z" },
    frame: { name: "Landing", width: 1280, height: 720 },
    nodes: normalizeFrame(landingFrame(), { ignoreLayers: ["Decoration/*"] }),
    image: image?.toString("base64"),
  };
}

const check = { name: "landing", url: "http://localhost:3000/" };

describe("runCheck", () => {
  it("captures at the frame width and reports issues", async () => {
    const capture = fakeCapture();
    const report = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ viewport: { width: 1280, height: 900 } });
    expect(report.issues.some((i) => i.kind === "color" && i.designNodeName === "Hero Copy")).toBe(true);
    expect(report.summary.errors).toBeGreaterThan(0);
    expect(report.design.link).toBe("https://www.figma.com/design/AbC123/?node-id=1-2");
    expect(report.matches.find((m) => m.designName === "Hero Title")?.method).toBe("text");
    expect(report.images).toEqual({ page: expect.any(Buffer) });
    expect(report.notes).toEqual([]);
  });

  it("keeps accepted differences as info that no longer counts against the page", async () => {
    const plain = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture: fakeCapture() });
    const accepted = await runCheck({ ...check, accept: [{ layer: "Hero Copy", kind: "color", reason: "new brand colour" }] }, mergeConfig({ visual: { enabled: false } }), {
      design: design(),
      capture: fakeCapture(),
    });
    const issue = accepted.issues.find((i) => i.kind === "color" && i.designNodeName === "Hero Copy");
    expect(issue).toMatchObject({ severity: "info", accepted: true });
    expect(issue?.message).toMatch(/\(accepted: new brand colour\)$/);
    expect(accepted.summary.errors).toBeLessThan(plain.summary.errors);
  });

  it("notes web fonts that did not load", async () => {
    const capture = vi.fn(async (url: string, o?: unknown) => ({ ...(await fakeCapture()(url, o)), fontErrors: ["Brand Display"] }));
    const report = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(report.notes).toContain(
      "Web fonts that did not load: Brand Display. Text in them shows in a fallback font, so font family and size differences there may come from that.",
    );
  });

  it("tries a page again after a load failure when retries allow it", async () => {
    const good = fakeCapture();
    let calls = 0;
    const flaky = vi.fn(async (url: string, o?: unknown) => {
      calls++;
      if (calls === 1) throw new CaptureError("https://x.test/ answered with HTTP 502.");
      return good(url, o);
    });
    const report = await runCheck(check, mergeConfig({ visual: { enabled: false }, retries: 1 }), { design: design(), capture: flaky });
    expect(calls).toBe(2);
    expect(report.issues.length).toBeGreaterThan(0);

    const missing = vi.fn(async () => {
      throw new CaptureError("https://x.test/ answered with HTTP 404.");
    });
    await expect(runCheck(check, mergeConfig({ visual: { enabled: false }, retries: 3 }), { design: design(), capture: missing })).rejects.toThrow(/404/);
    expect(missing).toHaveBeenCalledTimes(1);
  });

  it("keeps a password in the page URL out of the report and the log", async () => {
    const lines: string[] = [];
    const logger = createLogger({ level: "debug", write: (line) => lines.push(line) });
    const capture = fakeCapture();
    const url = "https://qa:hunter2@staging.example.com/";
    const report = await runCheck({ ...check, url }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture, logger });
    expect(capture.mock.calls[0]?.[0]).toBe(url);
    expect(report.url).toBe("https://qa:***@staging.example.com/");
    expect(report.finalUrl).toBe("https://qa:***@staging.example.com/");
    expect(lines.join("\n")).not.toContain("hunter2");
  });

  it("sends the check's extra headers with the page", async () => {
    const capture = fakeCapture();
    const headers = { "x-vercel-protection-bypass": "secret" };
    await runCheck({ ...check, headers }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ headers });
  });

  it("logs in to a basic-auth staging site without showing the password", async () => {
    const lines: string[] = [];
    const logger = createLogger({ level: "debug", write: (line) => lines.push(line) });
    const capture = fakeCapture();
    const auth = { username: "qa", password: "hunter2" };
    const report = await runCheck({ ...check, auth }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture, logger });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ httpCredentials: auth });
    expect(lines.join("\n")).not.toContain("hunter2");
    expect(JSON.stringify(report)).not.toContain("hunter2");
  });

  it("gives a slow page the check's timeout", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, timeout: 90_000 }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ timeoutMs: 90_000 });
  });

  it("shows the page in the check's colour scheme", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, colorScheme: "dark" }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ colorScheme: "dark" });
  });

  it("gives the page the check's time zone", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, timezone: "Asia/Jakarta" }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ timezone: "Asia/Jakarta" });
  });

  it("watches the config's own hide, remove and ignore selectors and notes the ones that matched nothing", async () => {
    const base = fakeCapture();
    const capture = vi.fn(async (url: string, options?: unknown) => ({ ...(await base(url, options)), unusedSelectors: ["#cookie-bannr"] }));
    const report = await runCheck(
      { ...check, hide: ["#cookie-bannr"], remove: [".notice"], ignore: [".ad"], hidePresets: ["wordpress"] },
      mergeConfig({ visual: { enabled: false } }),
      { design: design(), capture },
    );
    // Preset selectors are a wide net, so they are not watched
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ watchSelectors: ["#cookie-bannr", ".notice", ".ad"] });
    expect(report.notes).toContain("Selectors from the config matched nothing on this page: #cookie-bannr. Check for a typo, or whether the element is on this page.");
  });

  it("notes clicks that failed and images that were still loading", async () => {
    const base = fakeCapture();
    const capture = vi.fn(async (url: string, options?: unknown) => ({ ...(await base(url, options)), failedClicks: ["#tab-2"], imagesLoading: 2 }));
    const report = await runCheck({ ...check, click: ["#tab-2"] }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(report.notes).toContain("Could not click #tab-2, so what it opens is not in the capture. The element may be missing, hidden or covered by another.");
    expect(report.notes).toContain("2 images were still loading when the screenshot was taken, so the pixel diff may show gaps.");
  });

  it("notes data-figma tags that name no layer of the frame", async () => {
    const base = fakeCapture();
    const capture = vi.fn(async (url: string, options?: unknown) => {
      const result = await base(url, options);
      return { ...result, elements: [...result.elements, { ...result.elements[0]!, id: "extra", figmaHint: "Hero Titel" }] };
    });
    const report = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(report.notes).toContain('data-figma tags or selectors name layers that are not in the frame: "Hero Titel" (did you mean "Hero Title"?).');
  });

  it("asks for the check's browser engine and says which it was", async () => {
    const capture = fakeCapture();
    const report = await runCheck({ ...check, browser: "webkit" }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ engine: "webkit" });
    expect(report.browser).toBe("webkit");
    expect((await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture })).browser).toBeUndefined();
  });

  it("leaves dynamic text out of the pixel diff", async () => {
    // The design shows a dark block where the title is; the page is plain white
    const png = solidPng(1280, 720, [255, 255, 255]);
    for (let y = 152; y < 216; y++) for (let x = 64; x < 824; x++) png.data.fill(0, (y * 1280 + x) * 4, (y * 1280 + x) * 4 + 3);
    const withTitle = (dynamic: boolean): DesignSnapshot => ({
      ...design(writePng(png)),
      nodes: design().nodes.map((n) => (n.name === "Hero Title" && dynamic ? { ...n, dynamicText: true } : n)),
    });
    const plain = await runCheck(check, mergeConfig({}), { design: withTitle(false), capture: fakeCapture() });
    const dynamic = await runCheck(check, mergeConfig({}), { design: withTitle(true), capture: fakeCapture() });
    expect(plain.visual?.diffPixels).toBeGreaterThan(40_000);
    expect(dynamic.visual?.diffPixels).toBe(0);
  });

  it("reports a page without a mobile viewport tag when checked as a phone", async () => {
    const base = fakeCapture(390);
    const capture = vi.fn(async (url: string, options?: unknown) => ({ ...(await base(url, options)), layoutWidth: 980, documentWidth: 980 }));
    const report = await runCheck({ ...check, mobile: true, viewport: { width: 390, height: 844 } }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    const viewport = report.issues.find((i) => i.message.startsWith("The page has no mobile viewport tag"));
    expect(viewport).toMatchObject({ kind: "size", severity: "error", expected: "390px", actual: "980px" });
    // Laid out at 980px, the page does not scroll sideways on top of that
    expect(report.issues.some((i) => i.message.includes("scrolls sideways"))).toBe(false);
  });

  it("notes that Firefox cannot open a page as a phone", async () => {
    const report = await runCheck({ ...check, mobile: true, browser: "firefox", viewport: { width: 390, height: 844 } }, mergeConfig({ visual: { enabled: false } }), {
      design: design(),
      capture: fakeCapture(390),
    });
    expect(report.notes.some((n) => n.startsWith("Firefox has no phone mode"))).toBe(true);
  });

  it("passes the block list to the capture", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, block: ["*hotjar.com*"] }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ block: ["*hotjar.com*"] });
  });

  it("opens the page in the check's language", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, locale: "id-ID" }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ locale: "id-ID" });
  });

  it("uses the check's own tolerances on top of the top-level ones", async () => {
    const strict = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture: fakeCapture() });
    const loose = await runCheck(
      { ...check, tolerances: { color: { warn: 1000, error: 1000 } } },
      mergeConfig({ visual: { enabled: false } }),
      { design: design(), capture: fakeCapture() },
    );
    const geometry = (r: typeof strict) => r.issues.filter((i) => i.kind === "color").length;
    expect(geometry(strict)).toBeGreaterThan(0);
    expect(geometry(loose)).toBe(0);
  });

  it("skips the check's own disabled rules", async () => {
    const report = await runCheck({ ...check, disabledRules: ["color"] }, mergeConfig({ visual: { enabled: false } }), {
      design: design(),
      capture: fakeCapture(),
    });
    expect(report.issues.some((i) => i.kind === "color")).toBe(false);
    const render = writePng(solidPng(1280, 720, [0, 0, 0]));
    const noVisual = await runCheck({ ...check, disabledRules: ["visual"] }, mergeConfig(), { design: design(render), capture: fakeCapture() });
    expect(noVisual.visual).toBeUndefined();
  });

  it("opens the page as a phone when the check says mobile", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, mobile: true }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ mobile: true });
  });

  it("passes the selectors to click to the capture", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, click: ["#accept-cookies"] }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ click: ["#accept-cookies"] });
  });

  it("passes the selectors to remove to the capture", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, remove: [".notice-bar"] }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ remove: [".notice-bar"] });
  });

  it("passes a saved login session to the browser", async () => {
    const capture = fakeCapture();
    await runCheck({ ...check, storageState: "/tmp/auth.json" }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(capture.mock.calls[0]?.[1]).toMatchObject({ storageState: "/tmp/auth.json" });
  });

  it("notes when the page sent the browser to a login page", async () => {
    const capture = vi.fn(async (url: string, options?: unknown) => ({
      ...(await fakeCapture()(url, options)),
      finalUrl: "https://staging.test/wp-login.php?redirect_to=%2Fpricing",
    }));
    const report = await runCheck({ ...check, url: "https://staging.test/pricing" }, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(report.notes.some((n) => n.includes("sent the browser to a login page"))).toBe(true);
    expect(looksLikeLogin("https://x.test/account/login")).toBe(true);
    expect(looksLikeLogin("https://x.test/auth/callback")).toBe(true);
    expect(looksLikeLogin("https://x.test/blog/login-tips-for-users")).toBe(false);
    expect(looksLikeLogin("https://x.test/pricing")).toBe(false);
  });

  it("logs how the layers were paired with --verbose", async () => {
    const lines: string[] = [];
    const logger = createLogger({ level: "debug", write: (line) => lines.push(line) });
    await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture: fakeCapture(), logger });
    expect(lines.some((l) => /^\[debug\] Paired \d+ of \d+ layers: \d+ by tag, \d+ by text, \d+ by position$/.test(l))).toBe(true);
  });

  it("notes a page that shows no text at all", async () => {
    const capture = vi.fn(async (url: string, options?: unknown) => ({ ...(await fakeCapture()(url, options)), elements: [] }));
    const report = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(report.notes.some((n) => n.startsWith("The page shows no text at all"))).toBe(true);
    const normal = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture: fakeCapture() });
    expect(normal.notes.some((n) => n.startsWith("The page shows no text at all"))).toBe(false);
  });

  it("notes JavaScript errors the page threw while loading", async () => {
    const capture = vi.fn(async (url: string, options?: unknown) => ({
      ...(await fakeCapture()(url, options)),
      pageErrors: ["TypeError: Cannot read properties of undefined (reading 'map')"],
    }));
    const report = await runCheck(check, mergeConfig({ visual: { enabled: false } }), { design: design(), capture });
    expect(report.notes).toContain(
      "The page threw 1 JavaScript error while loading, so parts may not have rendered. First: TypeError: Cannot read properties of undefined (reading 'map')",
    );
  });

  it("adds the pixel diff when the design has a render", async () => {
    const render = writePng(solidPng(1280, 720, [0, 0, 0]));
    const report = await runCheck(check, mergeConfig(), { design: design(render), capture: fakeCapture() });
    expect(report.visual).toMatchObject({ diffPercent: 100, width: 1280, height: 720 });
    expect(report.issues[0]).toMatchObject({ kind: "visual", severity: "error" });
    expect(Object.keys(report.images ?? {}).sort()).toEqual(["design", "diff", "overlay", "page"]);
  });

  it("explains a skipped pixel diff and a width mismatch", async () => {
    const report = await runCheck({ ...check, viewport: { width: 1440, height: 900 } }, mergeConfig(), {
      design: design(),
      capture: fakeCapture(1440),
    });
    expect(report.notes.some((n) => n.includes("1440px wide but the frame is 1280px"))).toBe(true);
    expect(report.notes.some((n) => n.includes("pixel diff was skipped"))).toBe(true);
  });

  it("notes a Figma render that is larger than its frame", async () => {
    const render = writePng(solidPng(1320, 760, [255, 255, 255]));
    const report = await runCheck(check, mergeConfig(), { design: design(render), capture: fakeCapture() });
    expect(report.notes).toContain(
      "The Figma render is 1320×760 but the frame is 1280×720, usually because of shadows or layers outside the frame; the pixel diff may be shifted.",
    );
    const exact = await runCheck(check, mergeConfig(), { design: design(writePng(solidPng(1280, 720, [0, 0, 0]))), capture: fakeCapture() });
    expect(exact.notes.some((n) => n.includes("Figma render"))).toBe(false);
  });

  it("can switch the visual rule off", async () => {
    const render = writePng(solidPng(1280, 720, [0, 0, 0]));
    const report = await runCheck(check, mergeConfig({ disabledRules: ["visual"] }), { design: design(render), capture: fakeCapture() });
    expect(report.visual).toBeUndefined();
  });
});

describe("sidewaysScroll", () => {
  const el = (id: string, depth: number, x: number, width: number) => element({ id, depth, selector: `#${id}`, box: { x, y: 0, width, height: 10 } });

  it("names the outermost element that sticks out", () => {
    const issue = sidewaysScroll(900, 800, [el("page", 0, 0, 800), el("row", 1, 0, 900), el("img", 2, 100, 800)]);
    expect(issue).toMatchObject({ kind: "size", severity: "warning", elementSelector: "#row", expected: "800px", actual: "900px", delta: 100 });
    expect(issue?.message).toBe("The page is 900px wide in a 800px window, so it scrolls sideways. #row reaches 900px.");
  });

  it("is silent when the page fits", () => {
    expect(sidewaysScroll(800, 800, [el("page", 0, 0, 800)])).toBeUndefined();
    expect(sidewaysScroll(801, 800, [])).toBeUndefined();
  });
});
