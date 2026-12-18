const HTML: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape HTML */
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => HTML[c]!);
}

/** Escape XML */
export function escapeXml(value: unknown): string {
  return escapeHtml(value)
    .replace(/&#39;/g, "&apos;")
    // Characters XML 1.0 does not allow, which make CI parsers reject the whole file
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
}

/** Zero-width space: invisible, but stops GitHub from treating the text around it as a mention or reference */
const ZWSP = "\u200B";

/** Escape Markdown cell */
export function escapeMarkdownCell(value: unknown): string {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r\n?|\n/g, " ")
    .replace(/</g, "&lt;")
    // [text](url) and ![alt](src) in page text would become links or load images in the comment
    .replace(/[[\]]/g, (c) => `\\${c}`)
    // *bold*, _italic_, `code` and ~strike~ marks in page text show as typed
    .replace(/[*_`~]/g, (c) => `\\${c}`)
    // Bare addresses from the page are not turned into clickable links
    .replace(/\b(https?|ftp):(?=\/\/)/gi, `$1:${ZWSP}`)
    .replace(/\bwww\./gi, (m) => `${m.slice(0, 3)}${ZWSP}.`)
    // Page text like "Contact @support" must not notify a GitHub user or team in a PR comment
    .replace(/@(?=[A-Za-z0-9])/g, `@${ZWSP}`)
    // "#12", "GH-12" and "owner/repo#12" would link (and cross-reference) issues; colours like #111111 stay as they are
    .replace(/(?<!&)(#|\bGH-)(?=\d+\b)/gi, (mark: string) => (isHexColor(value) ? mark : `${mark}${ZWSP}`));
}

function isHexColor(value: unknown): boolean {
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(value ?? "").trim());
}

/** Drop terminal control characters (C0 except tab, DEL, C1) so page text cannot move the cursor or recolour output */
export function stripControl(value: unknown): string {
  // eslint-disable-next-line no-control-regex
  return String(value ?? "").replace(/[\u0000-\u0008\u000A-\u001F\u007F-\u009F]/g, (c) => (c === "\n" || c === "\r" ? " " : ""));
}

/** Safe file name */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "check";
}
