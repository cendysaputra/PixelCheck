import { relative, resolve } from "node:path";
import { ConfigError } from "../../errors.js";
import { toConsole } from "../../report/console.js";
import { mergeReports, readJsonReport } from "../../report/read.js";
import { checkReportFailed } from "../../report/totals.js";
import { writeReports } from "../../report/write.js";
import type { Severity } from "../../types.js";
import { parseFlags, REPORT_OPTIONS, splitList } from "../args.js";
import { parseFormats } from "../compare-config.js";
import { REPORT_HELP } from "../help.js";
import { type CliIO, EXIT } from "../io.js";

const FAIL_ON = ["error", "warning", "info", "never"];

/** Write reports again from one or more report.json files, merging them into one run */
export async function reportCommand(args: string[], io: CliIO): Promise<number> {
  const { values } = parseFlags(args, REPORT_OPTIONS);
  if (values.help) {
    io.stdout(REPORT_HELP);
    return EXIT.ok;
  }
  const sources = splitList(values.from);
  if (sources.length === 0) throw new ConfigError("report needs --from <report.json> (repeat it to merge several).", "Run pixelcheck report --help.");
  const failOn = values["fail-on"];
  if (failOn !== undefined && !FAIL_ON.includes(failOn)) throw new ConfigError(`--fail-on must be one of: ${FAIL_ON.join(", ")}.`);
  const runs = sources.map((p) => readJsonReport(resolve(io.cwd, p)));
  const run = mergeReports(runs, failOn as Severity | "never" | undefined);
  const names = run.checks.map((c) => c.name);
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) throw new ConfigError(`Check ${[...new Set(twice)].map((n) => `"${n}"`).join(", ")} is in more than one report.`, "Merge reports of different checks, such as the shards of one CI job.");

  const formats = parseFormats(splitList(values.format).length ? splitList(values.format) : ["html"]);
  const outDir = resolve(io.cwd, values.out ?? "pixelcheck-report");
  // Writing into a folder that holds one of the sources would delete its screenshots' report first
  if (formats.includes("json") && sources.some((p) => resolve(io.cwd, p) === resolve(outDir, "report.json"))) {
    throw new ConfigError("--out would overwrite a report.json given with --from.", "Write the merged report to another folder.");
  }
  const written = writeReports(run, outDir, formats);
  if (!values.quiet) {
    io.stdout(toConsole(run, { color: io.color, maxIssues: 0 }));
    io.stdout(`Wrote ${written.filter((p) => !p.endsWith(".png")).map((p) => relative(io.cwd, p) || p).join(", ")}\n`);
  }
  return run.checks.some((c) => checkReportFailed(c, run.failOn)) ? EXIT.failed : run.totals.notRun > 0 ? EXIT.error : EXIT.ok;
}
