/** Parse px length */
export function parsePx(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const v = value.trim();
  if (v === "" || v === "normal" || v === "auto") return null;
  // Browsers write very small or large numbers in exponent form ("1e-06px")
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(px)?$/i.exec(v);
  return m ? parseFloat(m[1] ?? "0") : null;
}

/** Resolve line height */
export function resolveLineHeight(value: string, fontSize: number): number | null {
  const v = value.trim();
  if (v === "normal") return null;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)) return parseFloat(v) * fontSize;
  if (v.endsWith("%")) return (parseFloat(v) / 100) * fontSize;
  return parsePx(v);
}

/** Resolve letter spacing */
export function resolveLetterSpacing(value: string, fontSize: number): number {
  const v = value.trim();
  if (v === "normal") return 0;
  if (v.endsWith("em")) return parseFloat(v) * fontSize;
  return parsePx(v) ?? 0;
}

/** Parse font weight */
export function parseFontWeight(value: string | number): number {
  if (typeof value === "number") return value;
  const v = value.trim().toLowerCase();
  if (v === "normal") return 400;
  if (v === "bold") return 700;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : 400;
}

/** Primary font family */
export function primaryFontFamily(value: string): string {
  const first = value.split(",")[0] ?? "";
  return first.trim().replace(/^["']|["']$/g, "");
}

/**
 * Family name as a person would write it: drops the hash that Next.js (next/font) adds ("__Inter_d65c78"),
 * and the "Variable"/"VF" suffix of variable font packages ("Inter Variable").
 */
export function canonicalFontFamily(value: string): string {
  let name = primaryFontFamily(value);
  const next = /^__(.+?)(?:_Fallback)?_[0-9a-f]{5,8}$/i.exec(name);
  if (next) name = next[1]!.replace(/_/g, " ");
  return name.replace(/[\s_-]+(?:variable|vf)$/i, "").trim();
}

/** Loose family comparison */
export function sameFontFamily(a: string, b: string): boolean {
  const norm = (s: string) => canonicalFontFamily(s).toLowerCase().replace(/[\s_-]+/g, "");
  return norm(a) === norm(b);
}

export function formatPx(value: number | null | undefined): string {
  if (value === null || value === undefined) return "auto";
  const rounded = Math.round(value * 100) / 100;
  return `${rounded}px`;
}
