/** Parse a CSS length in px ("16px", "16", "0") to a number. Returns null for other units or "normal". */
export function parsePx(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const v = value.trim();
  if (v === "" || v === "normal" || v === "auto") return null;
  const m = /^(-?\d*\.?\d+)(px)?$/.exec(v);
  return m ? parseFloat(m[1] ?? "0") : null;
}

/**
 * Resolve a computed line-height to px. Browsers return "normal" or a px
 * value; unitless numbers are multiplied by the font size.
 */
export function resolveLineHeight(value: string, fontSize: number): number | null {
  const v = value.trim();
  if (v === "normal") return null;
  if (/^-?\d*\.?\d+$/.test(v)) return parseFloat(v) * fontSize;
  if (v.endsWith("%")) return (parseFloat(v) / 100) * fontSize;
  return parsePx(v);
}

/** Resolve letter-spacing ("normal", "0.5px", "0.02em") to px. */
export function resolveLetterSpacing(value: string, fontSize: number): number {
  const v = value.trim();
  if (v === "normal") return 0;
  if (v.endsWith("em")) return parseFloat(v) * fontSize;
  return parsePx(v) ?? 0;
}

/** Map a CSS font-weight keyword or number to a number. */
export function parseFontWeight(value: string | number): number {
  if (typeof value === "number") return value;
  const v = value.trim().toLowerCase();
  if (v === "normal") return 400;
  if (v === "bold") return 700;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : 400;
}

/** Take the first family from a CSS font-family list and strip quotes. */
export function primaryFontFamily(value: string): string {
  const first = value.split(",")[0] ?? "";
  return first.trim().replace(/^["']|["']$/g, "");
}

/** Compare two font family names loosely ("Inter" == "inter", "Open Sans" == "OpenSans"). */
export function sameFontFamily(a: string, b: string): boolean {
  const norm = (s: string) => primaryFontFamily(s).toLowerCase().replace(/[\s_-]+/g, "");
  return norm(a) === norm(b);
}

export function formatPx(value: number | null | undefined): string {
  if (value === null || value === undefined) return "auto";
  const rounded = Math.round(value * 100) / 100;
  return `${rounded}px`;
}
