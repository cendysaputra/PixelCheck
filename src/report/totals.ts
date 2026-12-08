import { atLeast } from "../compare/severity.js";
import type { Issue, Severity } from "../types.js";
import type { CheckReport, RunReport } from "./types.js";

/** True when a check has an issue at or above the failOn level. */
export function checkFailed(issues: Issue[], failOn: Severity | "never"): boolean {
  if (failOn === "never") return false;
  return issues.some((i) => atLeast(i.severity, failOn));
}

export function buildRunReport(
  checks: CheckReport[],
  failOn: Severity | "never",
  version: string,
  now: Date = new Date(),
): RunReport {
  const sum = (pick: (c: CheckReport) => number) => checks.reduce((n, c) => n + pick(c), 0);
  return {
    tool: { name: "pixelcheck", version },
    generatedAt: now.toISOString(),
    checks,
    totals: {
      checks: checks.length,
      failed: checks.filter((c) => checkFailed(c.issues, failOn)).length,
      errors: sum((c) => c.summary.errors),
      warnings: sum((c) => c.summary.warnings),
      infos: sum((c) => c.summary.infos),
    },
    failOn,
  };
}
