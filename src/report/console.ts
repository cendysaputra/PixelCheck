import type { Severity } from "../types.js";
import { checkFailed } from "./totals.js";
import type { RunReport } from "./types.js";

export interface ConsoleOptions {
  color?: boolean;
  /** Issues listed per check; the rest are counted. */
  maxIssues?: number;
  /** Lowest severity to list. */
  minSeverity?: Severity;
}

const CODES = { red: 31, yellow: 33, gray: 90, green: 32, bold: 1, dim: 2 } as const;
type Style = keyof typeof CODES;

function painter(enabled: boolean) {
  return (style: Style, text: string) => (enabled ? `\u001b[${CODES[style]}m${text}\u001b[0m` : text);
}

const RANK: Record<Severity, number> = { info: 1, warning: 2, error: 3 };

/** Plain-text summary for the terminal. */
export function toConsole(run: RunReport, options: ConsoleOptions = {}): string {
  const paint = painter(options.color ?? false);
  const tag: Record<Severity, string> = {
    error: paint("red", "error  "),
    warning: paint("yellow", "warning"),
    info: paint("gray", "info   "),
  };
  const min = RANK[options.minSeverity ?? "warning"];
  const max = options.maxIssues ?? 20;
  const lines: string[] = [];

  for (const check of run.checks) {
    const failed = checkFailed(check.issues, run.failOn);
    const s = check.summary;
    lines.push(
      `${failed ? paint("red", "✖") : paint("green", "✔")} ${paint("bold", check.name)} ` +
        paint("dim", `score ${s.score} · ${s.errors} errors · ${s.warnings} warnings · ${s.matched}/${s.layers} layers matched`) +
        (check.visual ? paint("dim", ` · ${check.visual.diffPercent}% pixels differ`) : ""),
    );
    for (const note of check.notes) lines.push(`  ${paint("yellow", "!")} ${note}`);
    const shown = check.issues.filter((i) => RANK[i.severity] >= min);
    for (const i of shown.slice(0, max)) {
      const where = i.designNodeName ? paint("bold", i.designNodeName) + " " : "";
      lines.push(`  ${tag[i.severity]} ${where}${i.message}`);
    }
    if (shown.length > max) lines.push(paint("dim", `  …and ${shown.length - max} more in the report`));
  }

  const t = run.totals;
  lines.push(
    "",
    `${t.checks} check${t.checks === 1 ? "" : "s"}, ${t.failed} failed, ` +
      `${paint(t.errors ? "red" : "dim", `${t.errors} errors`)}, ${paint(t.warnings ? "yellow" : "dim", `${t.warnings} warnings`)}`,
  );
  return lines.join("\n") + "\n";
}
