import type { Browser } from "playwright";
import { launchBrowser } from "../capture/browser.js";
import type { PixelCheckConfig } from "../config/types.js";
import { summarize } from "../compare/summary.js";
import type { CheckConfig } from "../config/types.js";
import { ConfigError, PixelCheckError } from "../errors.js";
import { closestMatch } from "../util/text.js";
import { redactUrlCredentials as redact } from "../util/url.js";
import { buildRunReport } from "../report/totals.js";
import type { CheckReport, RunReport } from "../report/types.js";
import { type Logger, silentLogger } from "../util/logger.js";
import { type RunCheckOptions, runCheck } from "./check.js";
import { pixelcheckVersion } from "./version.js";

export interface RunOptions extends Omit<RunCheckOptions, "design" | "browser"> {
  /** Selected check names */
  only?: string[];
  browser?: Browser;
  /** Fake launcher hook */
  launch?: () => Promise<Browser>;
  logger?: Logger;
  /** Per-check callback */
  onCheck?: (report: CheckReport, index: number, total: number) => void;
  /** Checks run at the same time (default 1) */
  concurrency?: number;
}

/** Select checks */
export function selectChecks(config: Pick<PixelCheckConfig, "checks">, only?: string[]) {
  if (!only || only.length === 0) return config.checks;
  const names = new Set(config.checks.map((c) => c.name));
  const unknown = only.filter((n) => !names.has(n));
  if (unknown.length > 0) {
    const guesses = unknown.map((n) => closestMatch(n, [...names])).filter((g): g is string => Boolean(g));
    const hint = guesses.length ? `Did you mean ${guesses.map((g) => `"${g}"`).join(", ")}? ` : "";
    throw new ConfigError(`No check named ${unknown.map((n) => `"${n}"`).join(", ")}.`, `${hint}Known checks: ${[...names].join(", ") || "none"}.`);
  }
  return config.checks.filter((c) => only.includes(c.name));
}

/** Run all checks */
export async function runAll(config: PixelCheckConfig, options: RunOptions = {}): Promise<RunReport> {
  const log = options.logger ?? silentLogger;
  const checks = selectChecks(config, options.only);
  if (checks.length === 0) throw new ConfigError("There are no checks to run.", "Add one to pixelcheck.config.json, or pass --url and --figma.");

  const needsBrowser = !options.capture || options.launch !== undefined;
  const browser = options.browser ?? (needsBrowser ? await (options.launch ?? launchBrowser)() : undefined);
  const reports: CheckReport[] = new Array(checks.length);
  const workers = Math.max(1, Math.min(checks.length, Math.floor(options.concurrency ?? config.concurrency ?? 1)));
  let next = 0;
  let failure: unknown;
  const work = async () => {
    while (failure === undefined && next < checks.length) {
      const i = next++;
      const check = checks[i]!;
      log.info(`[${i + 1}/${checks.length}] ${check.name}`);
      let report: CheckReport;
      try {
        report = await runCheck(check, config, { ...options, browser });
      } catch (err) {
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
    if (browser && !options.browser) await browser.close();
  }
  if (failure !== undefined) throw failure;
  return buildRunReport(reports, config.failOn, pixelcheckVersion());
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
