import type { Browser } from "playwright";
import { type BrowserName, launchBrowser } from "../capture/browser.js";
import type { PixelCheckConfig } from "../config/types.js";
import { summarize } from "../compare/summary.js";
import { fetchDesign } from "../figma/fetch-design.js";
import type { DesignSnapshot } from "../figma/snapshot.js";
import type { CheckConfig } from "../config/types.js";
import { CaptureError, ConfigError, PixelCheckError } from "../errors.js";
import { globToRegExp } from "../util/glob.js";
import { closestMatch } from "../util/text.js";
import { redactUrlCredentials as redact } from "../util/url.js";
import { buildRunReport } from "../report/totals.js";
import type { CheckReport, RunReport } from "../report/types.js";
import { type Logger, silentLogger } from "../util/logger.js";
import { type RunCheckOptions, runCheck } from "./check.js";
import { pixelcheckVersion } from "./version.js";

export interface RunOptions extends Omit<RunCheckOptions, "design" | "browser"> {
  /** Selected check names; * matches anything */
  only?: string[];
  /** Check names to leave out; * matches anything */
  skip?: string[];
  browser?: Browser;
  /** Fake launcher hook; gets the engine a check asks for */
  launch?: (engine?: BrowserName) => Promise<Browser>;
  logger?: Logger;
  /** Per-check callback */
  onCheck?: (report: CheckReport, index: number, total: number) => void;
  /** Checks run at the same time (default 1) */
  concurrency?: number;
  /** Stop starting new checks once aborted; the report then holds the checks that finished */
  signal?: AbortSignal;
}

/** Select checks by name; a name with * picks every check it matches (case-insensitive) */
export function selectChecks(config: Pick<PixelCheckConfig, "checks">, only?: string[], skip?: string[]) {
  const names = config.checks.map((c) => c.name);
  const unknown = [...(only ?? []), ...(skip ?? [])].filter((n) => !names.some((name) => nameMatches(name, n)));
  if (unknown.length > 0) {
    const guesses = unknown.map((n) => closestMatch(n, names)).filter((g): g is string => Boolean(g));
    const hint = guesses.length ? `Did you mean ${guesses.map((g) => `"${g}"`).join(", ")}? ` : "";
    throw new ConfigError(`No check named ${unknown.map((n) => `"${n}"`).join(", ")}.`, `${hint}Known checks: ${names.join(", ") || "none"}.`);
  }
  const picked = config.checks.filter(
    (c) => (!only || only.length === 0 || only.some((n) => nameMatches(c.name, n))) && !(skip ?? []).some((n) => nameMatches(c.name, n)),
  );
  if (picked.length === 0 && config.checks.length > 0) {
    throw new ConfigError("--skip leaves no checks to run.", `Every check that was picked is also skipped. Known checks: ${names.join(", ")}.`);
  }
  return picked;
}

function nameMatches(name: string, pattern: string): boolean {
  return pattern.includes("*") ? globToRegExp(pattern).test(name) : name === pattern;
}

/** Figma frames fetched at the same time ahead of their checks; Figma rate-limits bursts */
const PREFETCH_LIMIT = 3;

/** Run all checks */
export async function runAll(config: PixelCheckConfig, options: RunOptions = {}): Promise<RunReport> {
  const log = options.logger ?? silentLogger;
  const startedAt = Date.now();
  const checks = selectChecks(config, options.only, options.skip);
  if (checks.length === 0) throw new ConfigError("There are no checks to run.", "Add one to pixelcheck.config.json, or pass --url and --figma.");

  // Checks of the same frame (often one long frame checked section by section with root) share one fetch
  const fetches = new Map<string, Promise<DesignSnapshot>>();
  const baseFetch = options.fetchDesign ?? fetchDesign;
  const sharedFetch: typeof fetchDesign = (url, opts) => {
    const key = `${url}\u0000${opts.withImage ? "img" : ""}`;
    let pending = fetches.get(key);
    if (!pending) {
      pending = baseFetch(url, opts);
      fetches.set(key, pending);
      // A failed fetch is not reused, so the next check gets its own try and error
      pending.catch(() => fetches.delete(key));
    }
    return pending;
  };

  // Fetch the frames of all checks in the background, a few at a time, while the browser starts and the
  // first pages load; each check then finds its design ready instead of waiting for Figma in turn
  const frames = options.token ? [...new Set(checks.filter((c) => c.figma && !c.design).map((c) => c.figma!))] : [];
  let fetching = 0;
  const prefetch = () => {
    while (fetching < PREFETCH_LIMIT && frames.length > 0 && !options.signal?.aborted) {
      const url = frames.shift()!;
      fetching++;
      sharedFetch(url, { token: options.token!, withImage: config.visual.enabled, cacheDir: options.cacheDir, cacheMinutes: config.cacheMinutes, logger: log })
        // The check that needs it reports the error; here it only frees the slot
        .catch(() => undefined)
        .finally(() => {
          fetching--;
          prefetch();
        });
    }
  };
  if (frames.length > 1) prefetch();

  const needsBrowser = !options.capture || options.launch !== undefined;
  // One browser per engine the checks ask for, started when the first check needs it. A browser this
  // run launched can crash on a huge page (out of memory); the checks after it get a new one.
  const ours = !options.browser && needsBrowser;
  const start = (engine: BrowserName) => (options.launch ? options.launch(engine) : launchBrowser({ browser: engine }));
  const browsers = new Map<BrowserName, Promise<Browser>>();
  const alive = (b: Browser | undefined) => b?.isConnected?.() !== false;
  const engineOf = (check: CheckConfig): BrowserName => check.browser ?? "chromium";
  const liveBrowser = async (engine: BrowserName): Promise<Browser | undefined> => {
    if (options.browser || !needsBrowser) return options.browser;
    const pending = browsers.get(engine);
    if (pending) {
      // A browser that could not start fails each check that needs it with the same error, without retrying
      const current = await pending;
      if (alive(current)) return current;
      log.warn("The browser closed unexpectedly; carrying on with a new one.");
    }
    const fresh = start(engine);
    browsers.set(engine, fresh);
    return fresh;
  };
  // Start the first check's browser now, while the designs are fetched, as before
  if (ours && checks[0]) void liveBrowser(engineOf(checks[0])).catch(() => undefined);
  const reports: CheckReport[] = new Array(checks.length);
  const workers = Math.max(1, Math.min(checks.length, Math.floor(options.concurrency ?? config.concurrency ?? 1)));
  let next = 0;
  let failure: unknown;
  const work = async () => {
    while (failure === undefined && next < checks.length && !options.signal?.aborted) {
      const i = next++;
      const check = checks[i]!;
      log.info(`[${i + 1}/${checks.length}] ${check.name}`);
      let report: CheckReport;
      try {
        report = await runCheck(check, config, { ...options, browser: await liveBrowser(engineOf(check)), fetchDesign: sharedFetch });
      } catch (err) {
        const used = await browsers.get(engineOf(check))?.catch(() => undefined);
        if (ours && used && !alive(used) && !(err instanceof ConfigError)) {
          const crash = new CaptureError("The browser closed while this page was being checked, often because the page used too much memory.", "The other checks use a new browser. Try root to check one section, or a smaller viewport.");
          log.error(`${check.name}: ${crash.message}`);
          reports[i] = notRunReport(check, crash);
          options.onCheck?.(reports[i]!, i, checks.length);
          continue;
        }
        // A broken page or design fails its own check; bad settings still stop the run
        if (!(err instanceof PixelCheckError) || err instanceof ConfigError) {
          failure ??= err;
          return;
        }
        log.error(`${check.name}: ${redact(err.message)}`);
        report = notRunReport(check, err);
      }
      reports[i] = report;
      options.onCheck?.(report, i, checks.length);
    }
  };
  try {
    await Promise.all(Array.from({ length: workers }, work));
  } finally {
    for (const pending of browsers.values()) await pending.then((b) => b.close()).catch(() => undefined);
  }
  if (failure !== undefined) throw failure;
  const done = reports.filter((r): r is CheckReport => r !== undefined);
  if (done.length < checks.length) {
    log.warn(`Stopped after ${done.length} of ${checks.length} checks.`);
    return { ...buildRunReport(done, config.failOn, pixelcheckVersion()), durationMs: Date.now() - startedAt, stopped: { planned: checks.length } };
  }
  return { ...buildRunReport(reports, config.failOn, pixelcheckVersion()), durationMs: Date.now() - startedAt };
}

/** Report for a check whose page or design could not be loaded */
export function notRunReport(check: CheckConfig, err: PixelCheckError, now: Date = new Date()): CheckReport {
  return {
    name: check.name,
    url: redact(check.url),
    finalUrl: redact(check.url),
    title: "",
    design: { source: null, frame: { name: "", width: 0, height: 0 } },
    viewport: check.viewport ?? { width: 0, height: 0 },
    startedAt: now.toISOString(),
    durationMs: 0,
    summary: { ...summarize([], 0, 0), score: 0 },
    issues: [],
    matches: [],
    unmatched: [],
    notes: [],
    error: { message: redact(err.message), hint: err.hint },
  };
}
