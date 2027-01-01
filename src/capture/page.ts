import { existsSync } from "node:fs";
import type { Browser, BrowserContext } from "playwright";
import type { Viewport } from "../config/types.js";
import { CaptureError, PixelCheckError } from "../errors.js";
import type { PageElement, Rect } from "../types.js";
import { type Logger, silentLogger } from "../util/logger.js";
import { redactUrlCredentials as redact } from "../util/url.js";
import { type BrowserName, launchBrowser } from "./browser.js";
import { extractElements } from "./extract.js";
import { applySelectorHints } from "./hints.js";
import { parseElements } from "./parse.js";
import { globToRegExp } from "../util/glob.js";
import { buildPrepareCss, failedFonts, freezeMedia, MAX_SCROLL_PX, scrollThroughPage, waitForImages } from "./prepare.js";

export interface CaptureOptions {
  viewport: Viewport;
  /** Frame root selector */
  root?: string | null;
  hide?: string[];
  /** Selectors taken out of the layout (display: none) */
  remove?: string[];
  ignore?: string[];
  /** Layer selector hints */
  selectors?: Record<string, string>;
  /** Selectors clicked in order before capture */
  click?: string[];
  waitFor?: string;
  delay?: number;
  timeoutMs?: number;
  maxElements?: number;
  headers?: Record<string, string>;
  httpCredentials?: { username: string; password: string };
  /** Playwright storage state file (logged-in cookies) */
  storageState?: string;
  /** prefers-color-scheme (default light) */
  colorScheme?: "light" | "dark";
  /** Browser locale */
  locale?: string;
  /** IANA time zone the page sees */
  timezone?: string;
  /** URL patterns (with *) of requests to refuse */
  block?: string[];
  /** Cookies for the page's own site, name to value */
  cookies?: Record<string, string>;
  /** Open as a phone */
  mobile?: boolean;
  /** The config's own hide, remove and ignore selectors, checked for matching something */
  watchSelectors?: string[];
  /** Reuse open browser */
  browser?: Browser;
  /** Engine to launch when no browser is given */
  engine?: BrowserName;
  /** Longest a whole capture may take before its tab is closed (default 4× timeoutMs, at least 2 minutes) */
  captureLimitMs?: number;
  logger?: Logger;
}

export interface CaptureResult {
  url: string;
  finalUrl: string;
  title: string;
  viewport: Viewport;
  /** Root area screenshot */
  screenshot: Buffer;
  elements: PageElement[];
  rootBox: Rect;
  documentWidth: number;
  /** Width the page was laid out at; wider than the viewport on a phone when the page has no meta viewport */
  layoutWidth?: number;
  documentHeight: number;
  truncated: boolean;
  /** Boxes of ignored elements, relative to the screenshot */
  ignoredBoxes?: Rect[];
  /** Uncaught JavaScript errors while the page loaded (first few) */
  pageErrors?: string[];
  /** Selectors from the config that matched nothing on the page */
  unusedSelectors?: string[];
  /** click selectors that could not be clicked */
  failedClicks?: string[];
  /** Images still loading when the screenshot was taken */
  imagesLoading?: number;
  /** Font families whose web font files failed to load */
  fontErrors?: string[];
}

/** A current Android Chrome, so servers that sniff the browser name serve their phone markup */
export const MOBILE_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

/** Basic auth limited to the origin of the page under test */
export function scopedCredentials(pageUrl: string, creds: CaptureOptions["httpCredentials"]) {
  if (!creds) return undefined;
  try {
    return { ...creds, origin: new URL(pageUrl).origin };
  } catch {
    return creds;
  }
}

/** Extra headers for a request, only when it goes to the same origin as the page under test */
export function headersFor(requestUrl: string, pageUrl: string, headers: Record<string, string>): Record<string, string> | undefined {
  try {
    return new URL(requestUrl).origin === new URL(pageUrl).origin ? headers : undefined;
  } catch {
    return undefined;
  }
}

/** Capture page */
export async function capturePage(url: string, options: CaptureOptions): Promise<CaptureResult> {
  const log = options.logger ?? silentLogger;
  const timeout = options.timeoutMs ?? 30_000;
  if (options.storageState && !existsSync(options.storageState)) {
    throw new CaptureError(
      `Storage state file ${options.storageState} does not exist.`,
      "Save one after logging in: npx playwright codegen --save-storage=auth.json <login page>",
    );
  }
  const browser = options.browser ?? (await launchBrowser({ browser: options.engine }));
  let context: BrowserContext | undefined;
  // A page whose scripts never stop (an endless loop) would hang the run: past this, its tab is closed,
  // which ends whatever was waiting on it, and the check is reported as could not run
  const limitMs = options.captureLimitMs ?? Math.max(120_000, timeout * 4);
  let overLimit = false;
  const watchdog = setTimeout(() => {
    overLimit = true;
    void context?.close().catch(() => undefined);
  }, limitMs);
  try {
    context = await browser.newContext({
      viewport: options.viewport,
      deviceScaleFactor: 1,
      // Basic auth is only answered for the page's own origin, not for CDNs, fonts or analytics
      httpCredentials: scopedCredentials(url, options.httpCredentials),
      storageState: options.storageState,
      colorScheme: options.colorScheme ?? "light",
      locale: options.locale,
      timezoneId: options.timezone,
      // Firefox has no phone mode; there the phone's user agent and touch still apply
      ...(options.mobile ? { ...(browser.browserType?.().name() === "firefox" ? {} : { isMobile: true }), hasTouch: true, userAgent: MOBILE_USER_AGENT } : {}),
      reducedMotion: "reduce",
      // Bypass strict CSP
      bypassCSP: true,
    });
    const extra = options.headers && Object.keys(options.headers).length > 0 ? options.headers : undefined;
    const blocked = (options.block ?? []).filter((p) => p.trim()).map(globToRegExp);
    let refused = 0;
    if (extra || blocked.length > 0) {
      await context.route("**/*", (route) => {
        const requestUrl = route.request().url();
        // Never the page itself: blocking it would only make the check fail
        if (blocked.some((re) => re.test(requestUrl)) && requestUrl !== url) {
          refused++;
          return route.abort("blockedbyclient");
        }
        // Headers often carry a bypass key or access token: send them to the site under test only.
        // (extraHTTPHeaders on the context would send them to every third-party origin the page loads.)
        const headers = extra && headersFor(requestUrl, url, extra);
        return headers ? route.continue({ headers: { ...route.request().headers(), ...headers } }) : route.continue();
      });
    }
    const cookies = Object.entries(options.cookies ?? {});
    // Only http(s) pages have a site to set cookies for
    if (cookies.length > 0 && /^https?:/i.test(url)) await context.addCookies(cookies.map(([name, value]) => ({ name, value, url })));
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => {
      if (pageErrors.length < 5) pageErrors.push(err.message.split("\n")[0]!.slice(0, 200));
    });
    log.info(`Opening ${redact(url)} at ${options.viewport.width}x${options.viewport.height}`);
    let response;
    try {
      response = await page.goto(url, { waitUntil: "load", timeout });
    } catch (err) {
      throw new CaptureError(redact(`Could not open ${url}: ${(err as Error).message.split("\n")[0]}`));
    }
    if (response && response.status() >= 400) {
      throw new CaptureError(`${redact(url)} answered with HTTP ${response.status()}.`, "Check the URL, or pass headers/credentials for staging sites.");
    }
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => log.debug("Network did not go idle, continuing"));
    if (blocked.length > 0) log.debug(`Blocked ${refused} request(s) matching block`);
    await page.addStyleTag({ content: buildPrepareCss(options.hide, options.remove) });
    const media = await page.evaluate(freezeMedia);
    if (media > 0) log.debug(`Paused ${media} video/audio element(s) at the start`);
    await page.evaluate(scrollThroughPage, { stepPx: Math.max(200, options.viewport.height), maxPx: MAX_SCROLL_PX });
    const stillLoading = await page.evaluate(waitForImages, { timeoutMs: 5_000 });
    if (stillLoading > 0) log.warn(`${stillLoading} image(s) on ${redact(url)} were still loading after 5s; the screenshot may show gaps.`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const fontErrors = await page.evaluate(failedFonts).catch(() => [] as string[]);
    if (fontErrors.length > 0) log.warn(`Web fonts that did not load on ${redact(url)}: ${fontErrors.join(", ")}.`);
    const failedClicks: string[] = [];
    for (const selector of options.click ?? []) {
      try {
        await page.click(selector, { timeout: 5_000 });
        // Let what the click opens settle; animations are frozen already
        await page.waitForTimeout(100);
      } catch {
        log.warn(`Could not click ${selector} on ${redact(url)}; carrying on without it.`);
        failedClicks.push(selector);
      }
    }
    if (options.waitFor) {
      await page.waitForSelector(options.waitFor, { state: "visible", timeout }).catch(() => {
        throw new CaptureError(`Selector ${options.waitFor} did not appear within ${timeout}ms.`);
      });
    }
    if (options.delay) await page.waitForTimeout(options.delay);
    const unusedSelectors: string[] = [];
    if (options.selectors && Object.keys(options.selectors).length > 0) {
      const missing = await page.evaluate(applySelectorHints, options.selectors);
      for (const sel of missing) log.warn(`Selector ${sel} from the config matched nothing on ${redact(url)}`);
      unusedSelectors.push(...missing);
    }
    const watched = [...new Set((options.watchSelectors ?? []).map((s) => s.trim()).filter(Boolean))];
    if (watched.length > 0) {
      // A misspelt hide or ignore selector leaves the banner or ad in the screenshot without a word
      const none = await page.evaluate(
        (list) =>
          list.filter((sel) => {
            try {
              return document.querySelectorAll(sel).length === 0;
            } catch {
              return true;
            }
          }),
        watched,
      );
      for (const sel of none) log.warn(`Selector ${sel} from the config matched nothing on ${redact(url)}`);
      unusedSelectors.push(...none.filter((sel) => !unusedSelectors.includes(sel)));
    }

    const extracted = await page.evaluate(extractElements, {
      root: options.root ?? null,
      ignore: options.ignore ?? [],
      maxElements: options.maxElements ?? 5000,
    });
    if (!extracted.rootFound || (options.root && (extracted.rootBox.width === 0 || extracted.rootBox.height === 0))) {
      throw new CaptureError(`Root selector ${options.root} matched nothing visible.`);
    }
    const broken = extracted.elements.filter((e) => e.brokenImage).length;
    if (broken > 0) log.warn(`${broken} image(s) on ${redact(url)} did not load.`);
    if (extracted.truncated) log.warn(`Page has more than ${options.maxElements ?? 5000} elements; the rest were skipped.`);

    const rb = extracted.rootBox;
    const screenshot = options.root
      ? await page.screenshot({ clip: { x: rb.x, y: rb.y, width: rb.width, height: rb.height }, fullPage: true, animations: "disabled" })
      : await page.screenshot({ fullPage: true, animations: "disabled" });

    return {
      url,
      finalUrl: page.url(),
      title: await page.title(),
      viewport: options.viewport,
      screenshot,
      elements: parseElements(extracted.elements),
      rootBox: rb,
      documentWidth: extracted.documentWidth,
      layoutWidth: extracted.layoutWidth,
      documentHeight: extracted.documentHeight,
      truncated: extracted.truncated,
      ignoredBoxes: extracted.ignoredBoxes ?? [],
      pageErrors,
      fontErrors,
      unusedSelectors,
      failedClicks,
      imagesLoading: stillLoading,
    };
  } catch (err) {
    // Anything else the browser throws (the page crashed, a frame went away, a Playwright timeout) is
    // a problem with this page: report it as this check's, so the other checks still run
    if (overLimit) {
      throw new CaptureError(redact(`${url} did not finish loading and settling within ${Math.max(1, Math.round(limitMs / 1000))}s.`), "The page may run a script that never ends. Try waitFor, or hide or block what keeps it busy.");
    }
    if (err instanceof PixelCheckError) throw err;
    const message = (err as Error)?.message?.split("\n")[0] ?? String(err);
    throw new CaptureError(redact(`Capturing ${url} failed: ${message}`), /crash/i.test(message) ? "The page crashed the browser tab, often from running out of memory. Try root or a smaller viewport." : undefined);
  } finally {
    clearTimeout(watchdog);
    await context?.close().catch(() => undefined);
    if (!options.browser) await browser.close();
  }
}
