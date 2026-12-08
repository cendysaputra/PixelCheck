import type { Browser } from "playwright";
import { launchBrowser } from "../capture/browser.js";
import type { PixelCheckConfig } from "../config/types.js";
import { ConfigError } from "../errors.js";
import { buildRunReport } from "../report/totals.js";
import type { CheckReport, RunReport } from "../report/types.js";
import { type Logger, silentLogger } from "../util/logger.js";
import { type RunCheckOptions, runCheck } from "./check.js";
import { pixelcheckVersion } from "./version.js";

export interface RunOptions extends Omit<RunCheckOptions, "design" | "browser"> {
  /** Run only the checks with these names. */
  only?: string[];
  browser?: Browser;
  /** Swap in a fake browser launcher for tests. */
  launch?: () => Promise<Browser>;
  logger?: Logger;
  /** Called after each check, e.g. to print progress. */
  onCheck?: (report: CheckReport, index: number, total: number) => void;
}

/** Pick the checks to run, failing loudly on a name that does not exist. */
export function selectChecks(config: Pick<PixelCheckConfig, "checks">, only?: string[]) {
  if (!only || only.length === 0) return config.checks;
  const names = new Set(config.checks.map((c) => c.name));
  const unknown = only.filter((n) => !names.has(n));
  if (unknown.length > 0) {
    throw new ConfigError(`No check named ${unknown.map((n) => `"${n}"`).join(", ")}.`, `Known checks: ${[...names].join(", ") || "none"}.`);
  }
  return config.checks.filter((c) => only.includes(c.name));
}

/** Run every selected check with one shared browser and build the run report. */
export async function runAll(config: PixelCheckConfig, options: RunOptions = {}): Promise<RunReport> {
  const log = options.logger ?? silentLogger;
  const checks = selectChecks(config, options.only);
  if (checks.length === 0) throw new ConfigError("There are no checks to run.", "Add one to pixelcheck.config.json, or pass --url and --figma.");

  const needsBrowser = !options.capture || options.launch !== undefined;
  const browser = options.browser ?? (needsBrowser ? await (options.launch ?? launchBrowser)() : undefined);
  const reports: CheckReport[] = [];
  try {
    for (const [i, check] of checks.entries()) {
      log.info(`[${i + 1}/${checks.length}] ${check.name}`);
      const report = await runCheck(check, config, { ...options, browser });
      reports.push(report);
      options.onCheck?.(report, i, checks.length);
    }
  } finally {
    if (browser && !options.browser) await browser.close();
  }
  return buildRunReport(reports, config.failOn, pixelcheckVersion());
}
