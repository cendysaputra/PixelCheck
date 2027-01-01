import type { Severity } from "../types.js";
import { escapeMarkdownCell as cell } from "./escape.js";
import { checkReportFailed } from "./totals.js";
import { plural } from "./words.js";
import type { CheckReport, RunReport } from "./types.js";

export interface MarkdownOptions {
  /** Max table rows */
  maxIssues?: number;
  /** Hide info issues */
  hideInfo?: boolean;
  /** Tables with more rows than this are folded in a <details> block (default 10) */
  collapseAfter?: number;
  /** Longest output in characters; tables are cut to fit (default 60000, under GitHub's 65536 limit for a comment) */
  maxLength?: number;
}

/** GitHub refuses comments and job summaries longer than 65536 characters */
const DEFAULT_MAX_LENGTH = 60_000;

const LABEL: Record<Severity, string> = { error: "🔴 error", warning: "🟡 warning", info: "⚪ info" };

function checkSection(check: CheckReport, run: RunReport, options: MarkdownOptions): string {
  if (check.error) {
    const lines = [`## ⛔ ${cell(check.name)} (could not run)`, "", `- Page: ${check.url}`, "", `> ${cell(check.error.message)}`];
    if (check.error.hint) lines.push(">", `> ${cell(check.error.hint)}`);
    return lines.join("\n");
  }
  const failed = checkReportFailed(check, run.failOn);
  const s = check.summary;
  const lines = [
    `## ${failed ? "❌" : "✅"} ${cell(check.name)} (score ${s.score})`,
    "",
    // A list, since single line breaks would run these into one line on GitHub
    `- Page: ${check.finalUrl}`,
    check.design.link ? `- Design: [${cell(check.design.frame.name)}](${check.design.link})` : `- Design: ${cell(check.design.frame.name)}`,
    `- Viewport: ${check.viewport.width}×${check.viewport.height}${check.browser ? ` in ${check.browser === "webkit" ? "WebKit (Safari)" : "Firefox"}` : ""}`,
    `- ${plural(s.errors, "error")}, ${plural(s.warnings, "warning")}, ${s.matched} of ${s.layers} layers matched` +
      (check.visual ? `, ${check.visual.diffPercent}% pixels differ` : "") +
      (check.baseline ? `, ${check.baseline.newIssues} new, ${check.baseline.fixed} fixed` : ""),
  ];
  if (check.notes.length) lines.push("");
  // Notes can quote the page (a JavaScript error it threw), so they get the same escaping as table cells
  for (const note of check.notes) lines.push(`> ${cell(note)}`);

  const issues = check.issues.filter((i) => !(options.hideInfo && i.severity === "info"));
  if (issues.length === 0) {
    lines.push("", "No differences found.");
    return lines.join("\n");
  }
  const max = options.maxIssues ?? Infinity;
  // Long tables fold away so a PR comment stays readable; GitHub needs the blank lines around the table
  const fold = issues.length > (options.collapseAfter ?? 10);
  if (fold) lines.push("", `<details><summary>${plural(issues.length, "difference")}</summary>`);
  lines.push("", "| Severity | Layer | Issue | Expected | Actual |", "| --- | --- | --- | --- | --- |");
  for (const i of issues.slice(0, max)) {
    lines.push(
      `| ${LABEL[i.severity]}${i.isNew ? " 🆕" : ""} | ${cell(i.designNodeName ?? "")} | ${cell(i.message)} | ${cell(i.expected ?? "")}${fixCode(i.cssFix)} | ${cell(i.actual ?? "")} |`,
    );
  }
  if (issues.length > max) lines.push("", `…and ${issues.length - max} more.`);
  if (fold) lines.push("", "</details>");
  return lines.join("\n");
}

/** The CSS fix as inline code; anything that could end the code span or the table cell is dropped */
function fixCode(fix: string | undefined): string {
  const safe = fix?.replace(/[`|<>\r\n\\]/g, "").trim();
  return safe ? `<br>\`${safe}\`` : "";
}

/** Markdown report, cut to fit maxLength */
export function toMarkdown(run: RunReport, options: MarkdownOptions = {}): string {
  const limit = options.maxLength ?? DEFAULT_MAX_LENGTH;
  let text = render(run, options);
  // Halve the rows per table until it fits; every check keeps its heading and totals
  let rows = Math.max(...run.checks.map((c) => c.issues.length), 0);
  while (text.length > limit && rows > 0) {
    rows = Math.floor(rows / 2);
    text = render(run, { ...options, maxIssues: Math.min(rows, options.maxIssues ?? Infinity) });
  }
  if (text.length > limit) text = text.slice(0, limit - 80).replace(/\n[^\n]*$/, "") + "\n\n…report cut to fit; see the HTML report for the rest.\n";
  return text;
}

function render(run: RunReport, options: MarkdownOptions): string {
  const t = run.totals;
  const head = [
    "# PixelCheck report",
    "",
    `**${plural(t.checks, "check")} · ${t.failed} failed${t.notRun ? ` · ${t.notRun} could not run` : ""} · ${plural(t.errors, "error")} · ${plural(t.warnings, "warning")}**`,
  ];
  if (run.stopped) head.push("", `> Stopped early: ${t.checks} of ${run.stopped.planned} checks ran.`);
  if (run.baseline) head.push("", `Compared with ${cell(run.baseline.file)}: **${run.baseline.newIssues} new**, ${run.baseline.fixed} fixed. New issues are marked 🆕.`);
  // With several pages, one table up top says which to look at first
  if (run.checks.length > 2) {
    head.push("", "| Check | Result | Errors | Warnings | Score |", "| --- | --- | --- | --- | --- |");
    for (const c of run.checks) {
      const result = c.error ? "⛔ could not run" : checkReportFailed(c, run.failOn) ? "❌ failed" : "✅ passed";
      head.push(`| ${cell(c.name)} | ${result} | ${c.error ? "" : c.summary.errors} | ${c.error ? "" : c.summary.warnings} | ${c.error ? "" : c.summary.score} |`);
    }
  }
  const sections = run.checks.map((c) => checkSection(c, run, options));
  return [head.join("\n"), ...sections].join("\n\n") + "\n";
}
