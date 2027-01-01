import type { RunReport } from "./types.js";

const COLUMNS = ["check", "severity", "kind", "layer", "issue", "design", "page", "element", "x", "y", "width", "height", "figma style", "new", "css fix"];

/**
 * One cell: quoted when needed (RFC 4180), and text that a spreadsheet would run as a formula
 * (starting with = + - @ or a tab) gets a leading apostrophe, since page text ends up here.
 */
export function csvCell(value: unknown): string {
  let text = value === undefined || value === null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV report: one row per issue, for spreadsheets and issue trackers */
export function toCsv(run: RunReport): string {
  const rows = [COLUMNS.join(",")];
  for (const check of run.checks) {
    if (check.error) {
      rows.push([check.name, "error", "not-run", "", check.error.message, "", "", "", "", "", "", "", "", "", ""].map(csvCell).join(","));
      continue;
    }
    for (const i of check.issues) {
      const b = i.box;
      rows.push(
        [
          check.name,
          i.severity,
          i.kind,
          i.designNodeName,
          i.message,
          i.expected,
          i.actual,
          i.elementSelector,
          b && Math.round(b.x),
          b && Math.round(b.y),
          b && Math.round(b.width),
          b && Math.round(b.height),
          i.designStyle,
          // Only with --baseline; a sheet can then be filtered to what this change brought in
          i.isNew === undefined ? "" : i.isNew ? "yes" : "no",
          i.cssFix,
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }
  // BOM so Excel reads UTF-8 (ΔE, accents) correctly
  return "\uFEFF" + rows.join("\r\n") + "\r\n";
}
