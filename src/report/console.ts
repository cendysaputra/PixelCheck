import { atLeast } from "../compare/severity.js";
import type { Severity } from "../types.js";
import { stripControl as safe } from "./escape.js";
import { checkReportFailed } from "./totals.js";
import type { RunReport } from "./types.js";
import { plural } from "./words.js";

export interface ConsoleOptions {
  color?: boolean;
  /** Max listed issues */
  maxIssues?: number;
  /** Min listed severity */
  minSeverity?: Severity;
}

const CODES = { red: 31, yellow: 33, gray: 90, green: 32, bold: 1, dim: 2 } as const;
type Style = keyof typeof CODES;

function painter(enabled: boolean) {
  return (style: Style, text: string) => (enabled ? `\u001b[${CODES[style]}m${text}\u001b[0m` : text);
}

function seconds(ms: number): string {
  return ms < 10_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 1000)}s`;
}

/** Terminal summary */
export function toConsole(run: RunReport, options: ConsoleOptions = {}): string {
  const paint = painter(options.color ?? false);
  const tag: Record<Severity, string> = {
    error: paint("red", "error  "),
    warning: paint("yellow", "warning"),
    info: paint("gray", "info   "),
  };
  const min = options.minSeverity ?? "warning";
  const max = options.maxIssues ?? 20;
  const lines: string[] = [];

  for (const check of run.checks) {
    const failed = checkReportFailed(check, run.failOn);
    const s = check.summary;
    if (check.error) {
      lines.push(`${paint("red", "✖")} ${paint("bold", safe(check.name))} ${paint("red", "could not run:")} ${safe(check.error.message)}`);
      if (check.error.hint) lines.push(paint("dim", `  ${safe(check.error.hint)}`));
      continue;
    }
    lines.push(
      `${failed ? paint("red", "✖") : paint("green", "✔")} ${paint("bold", safe(check.name))} ` +
        paint("dim", `score ${s.score} · ${plural(s.errors, "error")} · ${plural(s.warnings, "warning")} · ${s.matched}/${s.layers} layers matched`) +
        (check.visual ? paint("dim", ` · ${check.visual.diffPercent}% pixels differ`) : "") +
        (check.durationMs > 0 ? paint("dim", ` · ${seconds(check.durationMs)}`) : ""),
    );
    for (const note of check.notes) lines.push(`  ${paint("yellow", "!")} ${safe(note)}`);
    const shown = check.issues.filter((i) => atLeast(i.severity, min));
    for (const i of shown.slice(0, max)) {
      const where = i.designNodeName ? paint("bold", safe(i.designNodeName)) + " " : "";
      const fresh = i.isNew ? paint("bold", "new ") : "";
      const fix = i.cssFix ? paint("dim", ` → ${safe(i.cssFix)}`) : "";
      lines.push(`  ${tag[i.severity]} ${fresh}${where}${safe(i.message)}${fix}`);
    }
    if (shown.length > max) {
      // Say what the rest is about, so a reader knows whether it is worth opening the report
      const kinds = new Map<string, number>();
      for (const i of shown.slice(max)) kinds.set(i.kind, (kinds.get(i.kind) ?? 0) + 1);
      const top = [...kinds].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4);
      const rest = kinds.size > top.length ? ", …" : "";
      lines.push(paint("dim", `  …and ${shown.length - max} more in the report (${top.map(([k, n]) => `${n} ${k}`).join(", ")}${rest})`));
    }
    const quiet = check.issues.length - shown.length;
    if (quiet > 0 && min === "warning") lines.push(paint("dim", `  ${plural(quiet, "info note")} not listed (--show-info lists them)`));
  }

  const t = run.totals;
  if (run.baseline) {
    const b = run.baseline;
    lines.push("", `Compared with ${safe(b.file)}: ${paint(b.newIssues ? "yellow" : "green", `${b.newIssues} new`)}, ${paint(b.fixed ? "green" : "dim", `${b.fixed} fixed`)}` + (b.newChecks.length ? paint("dim", ` (new checks: ${b.newChecks.map(safe).join(", ")})`) : "") + ".");
  }
  if (run.stopped) lines.push("", paint("yellow", `Stopped after ${t.checks} of ${run.stopped.planned} checks.`));
  lines.push(
    "",
    `${plural(t.checks, "check")}, ${t.failed} failed, ` +
      (t.notRun ? `${paint("red", `${t.notRun} could not run`)}, ` : "") +
      `${paint(t.errors ? "red" : "dim", plural(t.errors, "error"))}, ${paint(t.warnings ? "yellow" : "dim", plural(t.warnings, "warning"))}` +
      (run.durationMs !== undefined ? paint("dim", ` in ${seconds(run.durationMs)}`) : ""),
  );
  return lines.join("\n") + "\n";
}
