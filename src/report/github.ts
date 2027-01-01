import { atLeast } from "../compare/severity.js";
import type { Severity } from "../types.js";
import type { RunReport } from "./types.js";

export interface AnnotationOptions {
  /** Most annotations to print; GitHub shows 10 of each kind per step and 50 per job */
  max?: number;
  /** --fail-on-new: only new issues fail the run, so only they are errors */
  failOnlyNew?: boolean;
}

/** Escaping for the message part of a workflow command */
function data(value: string): string {
  return value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

/** Escaping for a property such as title */
function property(value: string): string {
  return data(value).replace(/:/g, "%3A").replace(/,/g, "%2C");
}

/**
 * GitHub Actions workflow commands (::error / ::warning) for the issues that fail the run and the
 * warnings, worst first, so they show on the workflow run and the pull request.
 */
export function toGithubAnnotations(run: RunReport, options: AnnotationOptions = {}): string {
  const max = options.max ?? 50;
  const lines: string[] = [];
  for (const check of run.checks) {
    if (check.error) lines.push(`::error title=${property(`PixelCheck ${check.name}: could not run`)}::${data(check.error.message)}`);
  }
  const issues = run.checks.flatMap((check) =>
    check.issues
      .filter((i) => atLeast(i.severity, "warning"))
      .map((i) => ({
        check: check.name,
        issue: i,
        fails: (check.failOn ?? run.failOn) !== "never" && atLeast(i.severity, (check.failOn ?? run.failOn) as Severity) && (!options.failOnlyNew || i.isNew === true),
      })),
  );
  issues.sort(
    (a, b) =>
      Number(b.fails) - Number(a.fails) ||
      Number(b.issue.isNew === true) - Number(a.issue.isNew === true) ||
      (a.issue.severity === "error" ? -1 : 1) - (b.issue.severity === "error" ? -1 : 1),
  );
  for (const { check, issue, fails } of issues) {
    const level = fails ? "error" : "warning";
    const where = `${issue.isNew ? " (new)" : ""}${issue.designNodeName ? `: ${issue.designNodeName}` : ""}`;
    // A second line with the fix; data() keeps the line break inside the annotation
    lines.push(`::${level} title=${property(`PixelCheck ${check}${where}`)}::${data(issue.cssFix ? `${issue.message}\nFix: ${issue.cssFix}` : issue.message)}`);
  }
  // Notes last, as notices: they explain issues (a font fell back, a login page) but fail nothing
  for (const check of run.checks) {
    for (const note of check.notes) lines.push(`::notice title=${property(`PixelCheck ${check.name}`)}::${data(note)}`);
  }
  const shown = lines.slice(0, max);
  if (lines.length > max) shown.push(`::notice title=PixelCheck::${lines.length - max} more issues are in the report.`);
  return shown.length ? shown.join("\n") + "\n" : "";
}
