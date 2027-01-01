import type { Browser } from "playwright";
import { capturePage } from "../capture/page.js";
import { withPresets } from "../capture/presets.js";
import { compareDesign } from "../compare/engine.js";
import { unknownHints } from "../match/matcher.js";
import { summarize } from "../compare/summary.js";
import { visualDiff, visualIssue } from "../compare/visual.js";
import { DEFAULT_VIEWPORT_HEIGHT } from "../config/defaults.js";
import type { CheckConfig, PixelCheckConfig, Tolerances } from "../config/types.js";
import type { fetchDesign } from "../figma/fetch-design.js";
import { figmaNodeLink } from "../figma/url.js";
import type { DesignSnapshot } from "../figma/snapshot.js";
import { pngSize } from "../report/html.js";
import type { CheckImages, CheckReport } from "../report/types.js";
import { applyAccepted } from "../compare/accept.js";
import type { Issue, PageElement } from "../types.js";
import { type Logger, silentLogger } from "../util/logger.js";
import { redactUrlCredentials as redact } from "../util/url.js";
import { CaptureError } from "../errors.js";
import { loadDesign } from "./design.js";

export interface RunCheckOptions {
  token?: string;
  cacheDir?: string;
  browser?: Browser;
  logger?: Logger;
  /** Preloaded design */
  design?: DesignSnapshot;
  /** Fake capture hook */
  capture?: typeof capturePage;
  /** Figma fetch hook; runAll shares one fetch between checks of the same frame */
  fetchDesign?: typeof fetchDesign;
  now?: () => Date;
}

type RunConfig = Pick<PixelCheckConfig, "tolerances" | "disabledRules" | "visual" | "cacheMinutes"> & Partial<Pick<PixelCheckConfig, "severity" | "retries">>;

/** Load failures worth another try: timeouts, network errors and server errors, not a 404 or a missing root */
export function isTransientCaptureError(err: unknown): boolean {
  if (!(err instanceof CaptureError)) return false;
  return /Could not open|answered with HTTP 5\d\d|did not appear within|Timeout|ERR_/i.test(err.message);
}

/** A URL of a login page: WordPress, and the usual /login, /signin and /auth paths */
export function looksLikeLogin(url: string): boolean {
  try {
    const u = new URL(url);
    return /(?:^|\/)(?:wp-login\.php|login|log-in|signin|sign-in|sso|auth)(?:\/|\.|$)/i.test(u.pathname) || /[?&]redirect_to=/.test(u.search);
  } catch {
    return false;
  }
}

/** Top-level tolerances with the check's own laid over them, field by field */
export function checkTolerances(base: Tolerances, own: CheckConfig["tolerances"]): Tolerances {
  if (!own) return base;
  const out = { ...base };
  for (const [key, value] of Object.entries(own)) {
    const k = key as keyof Tolerances;
    if (k in out && value) out[k] = { ...out[k], ...value };
  }
  return out;
}

/**
 * A page wider than the browser window scrolls sideways, which is a bug on any screen and a common one
 * on phones. Names the outermost element that sticks out the furthest, the usual place to fix it.
 */
export function sidewaysScroll(documentWidth: number, windowWidth: number, elements: PageElement[]): Issue | undefined {
  if (!(documentWidth > windowWidth + 1)) return undefined;
  let culprit: PageElement | undefined;
  for (const e of elements) {
    const right = e.box.x + e.box.width;
    if (right <= windowWidth + 1) continue;
    if (!culprit || e.depth < culprit.depth || (e.depth === culprit.depth && right > culprit.box.x + culprit.box.width)) culprit = e;
  }
  return {
    kind: "size",
    severity: "warning",
    message:
      `The page is ${Math.round(documentWidth)}px wide in a ${windowWidth}px window, so it scrolls sideways.` +
      (culprit ? ` ${culprit.selector} reaches ${Math.round(culprit.box.x + culprit.box.width)}px.` : ""),
    elementSelector: culprit?.selector,
    expected: `${windowWidth}px`,
    actual: `${Math.round(documentWidth)}px`,
    delta: Math.round(documentWidth - windowWidth),
    ...(culprit ? { box: culprit.box } : {}),
  };
}

/** Run one check */
export async function runCheck(check: CheckConfig, config: RunConfig, options: RunCheckOptions = {}): Promise<CheckReport> {
  const log = options.logger ?? silentLogger;
  const now = options.now ?? (() => new Date());
  const started = now();

  const design =
    options.design ??
    (await loadDesign(check, {
      token: options.token,
      withImage: config.visual.enabled,
      cacheDir: options.cacheDir,
      cacheMinutes: config.cacheMinutes,
      logger: log,
      fetch: options.fetchDesign,
    }));

  const viewport = check.viewport ?? { width: Math.round(design.frame.width), height: DEFAULT_VIEWPORT_HEIGHT };
  log.info(`Capturing ${redact(check.url)} at ${viewport.width}×${viewport.height}`);
  const captureOnce = () => (options.capture ?? capturePage)(check.url, {
    viewport,
    root: check.root,
    ...withPresets(check.hidePresets, check.hide, check.remove),
    ignore: check.ignore,
    watchSelectors: [...(check.hide ?? []), ...(check.remove ?? []), ...(check.ignore ?? [])],
    selectors: check.selectors,
    click: check.click,
    waitFor: check.waitFor,
    delay: check.delay,
    timeoutMs: check.timeout,
    headers: check.headers,
    httpCredentials: check.auth,
    storageState: check.storageState,
    colorScheme: check.colorScheme,
    locale: check.locale,
    timezone: check.timezone,
    block: check.block,
    cookies: check.cookies,
    mobile: check.mobile,
    browser: options.browser,
    engine: check.browser,
    logger: log,
  });
  let page: Awaited<ReturnType<typeof captureOnce>>;
  for (let attempt = 0; ; attempt++) {
    try {
      page = await captureOnce();
      break;
    } catch (err) {
      if (attempt >= (config.retries ?? 0) || !isTransientCaptureError(err)) throw err;
      log.warn(`${(err as Error).message} Trying again (${attempt + 1} of ${config.retries}).`);
    }
  }

  const result = compareDesign({ design: design.nodes, elements: page.elements, config: {
      ...config,
      tolerances: checkTolerances(config.tolerances, check.tolerances),
      disabledRules: [...config.disabledRules, ...(check.disabledRules ?? [])],
    },
  });
  const by = (method: string) => result.matches.filter((m) => m.method === method).length;
  log.debug(
    `Paired ${result.matches.length} of ${result.matches.length + result.unmatched.length} layers: ` +
      `${by("hint") + by("selector")} by tag, ${by("text")} by text, ${by("geometry")} by position`,
  );
  const issues: Issue[] = [...result.issues];
  const notes: string[] = [];
  let images: CheckImages = { page: page.screenshot };
  let visual: CheckReport["visual"];

  if (looksLikeLogin(page.finalUrl) && !looksLikeLogin(check.url)) {
    notes.push(
      `The page sent the browser to a login page (${redact(page.finalUrl)}), so the login form was compared, not the page. Set auth, headers or storageState for this check.`,
    );
  }
  const textOnPage = page.elements.filter((e) => e.text).length;
  if (textOnPage === 0 && design.nodes.some((n) => n.type === "text" && n.text?.trim())) {
    notes.push("The page shows no text at all; it may not have rendered (a blank page, a JavaScript error, or content that loads later). Try waitFor or delay.");
  }
  if (page.pageErrors && page.pageErrors.length > 0) {
    const n = page.pageErrors.length;
    notes.push(`The page threw ${n >= 5 ? "5 or more" : n} JavaScript error${n === 1 ? "" : "s"} while loading, so parts may not have rendered. First: ${page.pageErrors[0]}`);
  }
  if (page.fontErrors && page.fontErrors.length > 0) {
    notes.push(
      `Web fonts that did not load: ${page.fontErrors.slice(0, 5).join(", ")}. Text in them shows in a fallback font, so font family and size differences there may come from that.`,
    );
  }
  if (page.unusedSelectors && page.unusedSelectors.length > 0) {
    const list = page.unusedSelectors.slice(0, 5).join(", ") + (page.unusedSelectors.length > 5 ? ", …" : "");
    notes.push(`Selectors from the config matched nothing on this page: ${list}. Check for a typo, or whether the element is on this page.`);
  }
  if (design.unusedPatterns && design.unusedPatterns.length > 0) {
    notes.push(`ignoreLayers or dynamicText entries match no layer in the frame: ${design.unusedPatterns.map((p) => `"${p.pattern}" (did you mean "${p.suggestion}"?)`).join(", ")}.`);
  }
  const unknown = unknownHints(design.nodes, page.elements);
  if (unknown.length > 0) {
    const list = unknown.slice(0, 5).map((u) => `"${u.hint}" (did you mean "${u.layer}"?)`).join(", ") + (unknown.length > 5 ? ", …" : "");
    notes.push(`data-figma tags or selectors name layers that are not in the frame: ${list}.`);
  }
  if (check.mobile && check.browser === "firefox") {
    notes.push("Firefox has no phone mode, so this check used a phone's user agent and touch at the phone's size, but the page was not zoomed or laid out as on a phone. Use chromium or webkit for phone checks.");
  }
  if (page.failedClicks && page.failedClicks.length > 0) {
    notes.push(`Could not click ${page.failedClicks.join(", ")}, so what it opens is not in the capture. The element may be missing, hidden or covered by another.`);
  }
  if (page.imagesLoading) {
    notes.push(`${page.imagesLoading} image${page.imagesLoading === 1 ? " was" : "s were"} still loading when the screenshot was taken, so the pixel diff may show gaps.`);
  }
  if (page.truncated) notes.push("The page has more elements than PixelCheck reads; some were left out.");
  const layout = page.layoutWidth ?? viewport.width;
  if (check.mobile && layout > viewport.width + 1 && !check.root) {
    // A phone then shows the whole desktop-width page zoomed out: every size and position is off
    issues.push({
      kind: "size",
      severity: "error",
      message: `The page has no mobile viewport tag, so a phone lays it out ${Math.round(layout)}px wide and zooms it out to ${viewport.width}px. Add <meta name="viewport" content="width=device-width, initial-scale=1">.`,
      expected: `${viewport.width}px`,
      actual: `${Math.round(layout)}px`,
      delta: Math.round(layout - viewport.width),
    });
  }
  const sideways = sidewaysScroll(page.documentWidth, layout, page.elements);
  if (sideways && !check.root) issues.push(sideways);
  if (Math.abs(page.rootBox.width - design.frame.width) > 1) {
    notes.push(
      `The ${check.root ? "root element" : "page"} is ${Math.round(page.rootBox.width)}px wide but the frame is ${Math.round(design.frame.width)}px; positions may drift.`,
    );
  }

  if (config.visual.enabled && !config.disabledRules.includes("visual") && !check.disabledRules?.includes("visual")) {
    if (design.image) {
      const designPng = Buffer.from(design.image, "base64");
      const render = pngSize(designPng);
      const frame = design.frame;
      if (render.width > 0 && (Math.abs(render.width - frame.width) > 1 || Math.abs(render.height - frame.height) > 1)) {
        notes.push(
          `The Figma render is ${render.width}×${render.height} but the frame is ${Math.round(frame.width)}×${Math.round(frame.height)}, ` +
            "usually because of shadows or layers outside the frame; the pixel diff may be shifted.",
        );
      }
      // Text listed in dynamicText differs on purpose (a date, a price), so its area is left out of the
      // pixel diff, on both sides, like ignored elements
      const dynamic = [
        ...result.matches.filter((m) => m.design.dynamicText).flatMap((m) => [m.design.box, m.element.textBox ?? m.element.box]),
        ...result.unmatched.filter((n) => n.dynamicText).map((n) => n.box),
      ];
      const diff = visualDiff(designPng, page.screenshot, { threshold: config.visual.threshold, masks: [...(page.ignoredBoxes ?? []), ...dynamic] });
      visual = { diffPercent: diff.diffPercent, diffPixels: diff.diffPixels, width: diff.width, height: diff.height };
      images = { page: diff.page, design: designPng, diff: diff.diff, overlay: diff.overlay };
      const issue = visualIssue(diff, config.visual.maxDiffPercent);
      if (issue) {
        // Where the differing pixels gather, so the report can point at them
        const where = diff.regions.map((r) => ({
          kind: "visual" as const,
          severity: "info" as const,
          message: `Pixels differ most in this area: ${r.width}×${r.height} at ${r.x}, ${r.y} (${r.pixels} pixels).`,
          box: { x: r.x, y: r.y, width: r.width, height: r.height },
        }));
        issues.unshift(config.severity?.visual ? { ...issue, severity: config.severity.visual } : issue, ...where);
      }
    } else {
      notes.push("No Figma render in the design, so the pixel diff was skipped. Make the snapshot with images to get it.");
    }
  }

  const kept = applyAccepted(issues, check.accept);
  const layers = result.matches.length + result.unmatched.length;
  const src = design.source;
  return {
    name: check.name,
    url: redact(check.url),
    finalUrl: redact(page.finalUrl),
    title: page.title,
    design: {
      source: src,
      frame: design.frame,
      link: src ? figmaNodeLink(src.fileKey, src.nodeId) : undefined,
    },
    viewport,
    ...(check.browser && check.browser !== "chromium" ? { browser: check.browser } : {}),
    startedAt: started.toISOString(),
    durationMs: Math.max(0, now().getTime() - started.getTime()),
    summary: summarize(kept, layers, result.matches.length),
    issues: kept,
    matches: result.matches.map((m) => ({
      designId: m.design.id,
      designName: m.design.name,
      selector: m.element.selector,
      method: m.method,
      score: Math.round(m.score * 100) / 100,
    })),
    unmatched: result.unmatched.map((n) => ({ id: n.id, name: n.name, type: n.type, box: n.box })),
    visual,
    notes,
    images,
    ...(check.failOn ? { failOn: check.failOn } : {}),
  };
}
