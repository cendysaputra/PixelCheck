import type { Severity } from "../types.js";
import { escapeMarkdownCell as cell } from "./escape.js";
import { checkFailed } from "./totals.js";
import type { CheckReport, RunReport } from "./types.js";

export interface MarkdownOptions {
  /** Rows per check before the table is cut short (handy for PR comments). */
  maxIssues?: number;
  /** Leave out info-level issues. */
  hideInfo?: boolean;
}

const LABEL: Record<Severity, string> = { error: "🔴 error", warning: "🟡 warning", info: "⚪ info" };

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function checkSection(check: CheckReport, run: RunReport, options: MarkdownOptions): string {
  const failed = checkFailed(check.issues, run.failOn);
  const s = check.summary;
  const lines = [
    `## ${failed ? "❌" : "✅"} ${cell(check.name)} (score ${s.score})`,
    "",
    `Page: ${check.finalUrl}`,
    check.design.link ? `Design: [${cell(check.design.frame.name)}](${check.design.link})` : `Design: ${cell(check.design.frame.name)}`,
    `Viewport: ${check.viewport.width}×${check.viewport.height}`,
    `${plural(s.errors, "error")}, ${plural(s.warnings, "warning")}, ${s.matched} of ${s.layers} layers matched` +
      (check.visual ? `, ${check.visual.diffPercent}% pixels differ` : ""),
  ];
  for (const note of check.notes) lines.push(`> ${note}`);

  const issues = check.issues.filter((i) => !(options.hideInfo && i.severity === "info"));
  if (issues.length === 0) {
    lines.push("", "No differences found.");
    return lines.join("\n");
  }
  const max = options.maxIssues ?? Infinity;
  lines.push("", "| Severity | Layer | Issue | Expected | Actual |", "| --- | --- | --- | --- | --- |");
  for (const i of issues.slice(0, max)) {
    lines.push(
      `| ${LABEL[i.severity]} | ${cell(i.designNodeName ?? "")} | ${cell(i.message)} | ${cell(i.expected ?? "")} | ${cell(i.actual ?? "")} |`,
    );
  }
  if (issues.length > max) lines.push("", `…and ${issues.length - max} more.`);
  return lines.join("\n");
}

/** Markdown summary of a run, suitable for a PR comment or a job summary. */
export function toMarkdown(run: RunReport, options: MarkdownOptions = {}): string {
  const t = run.totals;
  const head = [
    "# PixelCheck report",
    "",
    `**${plural(t.checks, "check")} · ${t.failed} failed · ${plural(t.errors, "error")} · ${plural(t.warnings, "warning")}**`,
  ];
  const sections = run.checks.map((c) => checkSection(c, run, options));
  return [head.join("\n"), ...sections].join("\n\n") + "\n";
}
