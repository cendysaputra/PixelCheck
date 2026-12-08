import type { Browser } from "playwright";
import type { Viewport } from "../config/types.js";
import { CaptureError } from "../errors.js";
import type { PageElement, Rect } from "../types.js";
import { type Logger, silentLogger } from "../util/logger.js";
import { launchBrowser } from "./browser.js";
import { extractElements } from "./extract.js";
import { applySelectorHints } from "./hints.js";
import { parseElements } from "./parse.js";
import { buildPrepareCss, scrollThroughPage } from "./prepare.js";

export interface CaptureOptions {
  viewport: Viewport;
  /** Selector of the element that corresponds to the Figma frame. */
  root?: string | null;
  hide?: string[];
  ignore?: string[];
  /** Figma layer name to CSS selector, applied as data-figma hints. */
  selectors?: Record<string, string>;
  waitFor?: string;
  delay?: number;
  timeoutMs?: number;
  maxElements?: number;
  headers?: Record<string, string>;
  httpCredentials?: { username: string; password: string };
  /** Reuse an open browser instead of launching one. */
  browser?: Browser;
  logger?: Logger;
}

export interface CaptureResult {
  url: string;
  finalUrl: string;
  title: string;
  viewport: Viewport;
  /** PNG of the root area (the whole page by default). */
  screenshot: Buffer;
  elements: PageElement[];
  rootBox: Rect;
  documentWidth: number;
  documentHeight: number;
  truncated: boolean;
}

/** Open a page in Chromium and collect a screenshot plus every visible element. */
export async function capturePage(url: string, options: CaptureOptions): Promise<CaptureResult> {
  const log = options.logger ?? silentLogger;
  const timeout = options.timeoutMs ?? 30_000;
  const browser = options.browser ?? (await launchBrowser());
  const context = await browser.newContext({
    viewport: options.viewport,
    deviceScaleFactor: 1,
    extraHTTPHeaders: options.headers,
    httpCredentials: options.httpCredentials,
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    log.info(`Opening ${url} at ${options.viewport.width}x${options.viewport.height}`);
    let response;
    try {
      response = await page.goto(url, { waitUntil: "load", timeout });
    } catch (err) {
      throw new CaptureError(`Could not open ${url}: ${(err as Error).message.split("\n")[0]}`);
    }
    if (response && response.status() >= 400) {
      throw new CaptureError(`${url} answered with HTTP ${response.status()}.`, "Check the URL, or pass headers/credentials for staging sites.");
    }
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => log.debug("Network did not go idle, continuing"));
    await page.addStyleTag({ content: buildPrepareCss(options.hide) });
    await page.evaluate(scrollThroughPage, Math.max(200, options.viewport.height));
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (options.waitFor) {
      await page.waitForSelector(options.waitFor, { state: "visible", timeout }).catch(() => {
        throw new CaptureError(`Selector ${options.waitFor} did not appear within ${timeout}ms.`);
      });
    }
    if (options.delay) await page.waitForTimeout(options.delay);
    if (options.selectors && Object.keys(options.selectors).length > 0) {
      const missing = await page.evaluate(applySelectorHints, options.selectors);
      for (const sel of missing) log.warn(`Selector ${sel} from the config matched nothing on ${url}`);
    }

    const extracted = await page.evaluate(extractElements, {
      root: options.root ?? null,
      ignore: options.ignore ?? [],
      maxElements: options.maxElements ?? 5000,
    });
    if (!extracted.rootFound || (options.root && extracted.rootBox.width === 0)) {
      throw new CaptureError(`Root selector ${options.root} matched nothing visible.`);
    }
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
      documentHeight: extracted.documentHeight,
      truncated: extracted.truncated,
    };
  } finally {
    await context.close();
    if (!options.browser) await browser.close();
  }
}
