export { toConsole, type ConsoleOptions } from "./console.js";
export { escapeHtml, escapeMarkdownCell, escapeXml, slugify } from "./escape.js";
export { pngSize, toHtml } from "./html.js";
export { JSON_REPORT_VERSION, toJson, type ImageFiles } from "./json.js";
export { toJunit } from "./junit.js";
export { toMarkdown, type MarkdownOptions } from "./markdown.js";
export { buildRunReport, checkFailed, checkReportFailed } from "./totals.js";
export type { CheckImages, CheckReport, MatchSummary, RunReport } from "./types.js";
export { REPORT_FORMATS, writeReports, type ReportFormat } from "./write.js";
