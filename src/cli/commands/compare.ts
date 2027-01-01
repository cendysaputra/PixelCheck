import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { withEnvFile } from "../../config/env-file.js";
import { launchBrowser } from "../../capture/browser.js";
import { ConfigError } from "../../errors.js";
import { applyBaseline, readBaseline } from "../../report/baseline.js";
import { toConsole } from "../../report/console.js";
import { toGithubAnnotations } from "../../report/github.js";
import { checkReportFailed } from "../../report/totals.js";
import { writeReports } from "../../report/write.js";
import { type RunOptions, runAll, selectChecks } from "../../run/run.js";
import { redactUrlCredentials } from "../../util/url.js";
import type { PixelCheckConfig } from "../../config/types.js";
import { createLogger } from "../../util/logger.js";
import { COMPARE_OPTIONS, parseFlags, splitList } from "../args.js";
import { resolveCompareConfig } from "../compare-config.js";
import { COMPARE_HELP } from "../help.js";
import { cacheDirFor, type CliIO, EXIT } from "../io.js";
import { openFile } from "../open-file.js";
import { resolveToken, TOKEN_FLAG_WARNING } from "../token.js";

/** Test hooks */
export type CompareDeps = Pick<RunOptions, "capture" | "launch"> & {
  /** Opens the HTML report for --open */
  openFile?: (path: string) => void;
};

export async function compareCommand(args: string[], io: CliIO, deps: CompareDeps = {}): Promise<number> {
  const { values } = parseFlags(args, COMPARE_OPTIONS);
  if (values.help) {
    io.stdout(COMPARE_HELP);
    return EXIT.ok;
  }
  if (values["env-file"]) io = { ...io, env: withEnvFile(resolve(io.cwd, values["env-file"]), io.env) };
  const { config, file } = resolveCompareConfig(values, io.cwd, io.env);
  const maxIssues = values["max-issues"] === undefined ? undefined : Number(values["max-issues"]);
  if (maxIssues !== undefined && (!Number.isInteger(maxIssues) || maxIssues < 0)) {
    throw new ConfigError(`--max-issues "${values["max-issues"]}" is not a whole number.`);
  }
  const logger = createLogger({
    level: values.quiet ? "error" : values.verbose ? "debug" : "info",
    write: (line) => io.stderr(line + "\n"),
  });
  if (values["fail-on-new"] && !values.baseline) throw new ConfigError("--fail-on-new needs --baseline <earlier report.json> to tell which issues are new.");
  if (file) logger.debug(`Using ${file}`);
  if (values["dry-run"]) {
    io.stdout(describeChecks(config, splitList(values.only), file, splitList(values.skip)));
    return EXIT.ok;
  }
  if (values.token !== undefined && !values.quiet) io.stderr(TOKEN_FLAG_WARNING);
  // Read before the run: the baseline is often last run's report.json, which this run overwrites
  const baseline = values.baseline ? loadBaseline(resolve(io.cwd, values.baseline), logger) : undefined;

  const controller = new AbortController();
  const removeInterrupt = io.onInterrupt?.(() => {
    io.stderr("Stopping after the checks that are running; press Ctrl+C again to quit now.\n");
    controller.abort();
  });
  const measured = await runAll(config, {
    capture: deps.capture,
    // PIXELCHECK_CHROMIUM may come from --env-file, which only this command's environment has
    launch: deps.launch ?? (io.env.PIXELCHECK_CHROMIUM ? () => launchBrowser({ executablePath: io.env.PIXELCHECK_CHROMIUM }) : undefined),
    signal: controller.signal,
    only: splitList(values.only),
    skip: splitList(values.skip),
    token: await resolveToken(values, io),
    cacheDir: cacheDirFor(io),
    logger,
  }).finally(() => removeInterrupt?.());
  const run = baseline ? applyBaseline(measured, baseline.checks, relative(io.cwd, baseline.path) || baseline.path, baseline.generatedAt) : measured;

  const written = writeReports(run, config.outDir, config.formats);
  // Workflow commands must go to stdout to be picked up; on by flag, or by default inside GitHub Actions
  const annotate = !values["no-annotations"] && (values.annotations ?? io.env.GITHUB_ACTIONS === "true");
  if (annotate) io.stdout(toGithubAnnotations(run, { failOnlyNew: values["fail-on-new"] }));
  if (values.quiet) {
    const t = run.totals;
    io.stdout(`${t.checks} checks, ${t.failed} failed, ${t.notRun ? `${t.notRun} could not run, ` : ""}${t.errors} errors, ${t.warnings} warnings\n`);
  } else {
    io.stdout(toConsole(run, { color: io.color, maxIssues, minSeverity: values["show-info"] ? "info" : "warning" }));
    const html = written.find((p) => p.endsWith("report.html"));
    const shown = html ?? config.outDir;
    io.stdout(`Report: ${relative(io.cwd, shown) || shown}\n`);
  }
  if (values.open) {
    const html = written.find((p) => p.endsWith("report.html"));
    if (!html) logger.warn('--open needs the html report; add "html" to formats or --format html.');
    else if (io.env.CI) logger.debug("Not opening the report on a CI machine.");
    else (deps.openFile ?? openFile)(html);
  }
  if (run.stopped) return EXIT.interrupted;
  if (run.totals.notRun > 0) return EXIT.error;
  // With --fail-on-new, issues the baseline already had are tolerated: a site can adopt PixelCheck and
  // only block changes that make things worse
  const failing = values["fail-on-new"] ? run.checks.map((c) => ({ ...c, issues: c.issues.filter((i) => i.isNew) })) : run.checks;
  return failing.some((c) => checkReportFailed(c, run.failOn)) ? EXIT.failed : EXIT.ok;
}

/** An earlier report.json to compare with; a missing file (the first run) only warns */
function loadBaseline(path: string, logger: ReturnType<typeof createLogger>) {
  if (!existsSync(path)) {
    logger.warn(`No baseline report at ${path}; every issue counts as new this time.`);
    return { path, checks: new Map<string, Set<string>>(), generatedAt: undefined };
  }
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  } catch (err) {
    throw new ConfigError(`--baseline ${path} is not valid JSON: ${(err as Error).message}`);
  }
  const checks = readBaseline(json);
  if (!checks) throw new ConfigError(`--baseline ${path} is not a PixelCheck report.json.`, "Point it at report.json from an earlier run (needs the json format).");
  const generatedAt = typeof (json as { generatedAt?: unknown }).generatedAt === "string" ? (json as { generatedAt: string }).generatedAt : undefined;
  return { path, checks, generatedAt };
}

/** What a run would do, without opening a browser or calling Figma */
export function describeChecks(config: PixelCheckConfig, only: string[], file: string | null, skip: string[] = []): string {
  const checks = selectChecks(config, only, skip);
  const lines = [`Config ${file ?? "from flags"} is valid. ${checks.length} check${checks.length === 1 ? "" : "s"} would run:`];
  for (const c of checks) {
    const design = c.design ? `snapshot ${c.design}` : `Figma ${c.figma}`;
    const extras = [c.root && `root ${c.root}`, c.viewport && `${c.viewport.width}×${c.viewport.height}`].filter(Boolean).join(", ");
    lines.push(`  ${c.name}: ${redactUrlCredentials(c.url)} vs ${design}${extras ? ` (${extras})` : ""}`);
  }
  lines.push(`Reports: ${config.formats.join(", ")} in ${config.outDir}`);
  return lines.join("\n") + "\n";
}
