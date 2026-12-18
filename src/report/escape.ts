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

/** Escape Markdown cell */
export function escapeMarkdownCell(value: unknown): string {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r\n?|\n/g, " ")
    .replace(/</g, "&lt;");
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
