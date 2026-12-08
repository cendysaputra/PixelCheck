import type { Tolerance } from "../config/types.js";
import type { Severity } from "../types.js";

const RANK: Record<Severity, number> = { info: 1, warning: 2, error: 3 };

/** Classify a difference against a tolerance. Null means "within tolerance". */
export function classify(delta: number, tolerance: Tolerance): Severity | null {
  const d = Math.abs(delta);
  // Round away float noise such as 0.30000000000000004.
  const r = Math.round(d * 1000) / 1000;
  if (r > tolerance.error) return "error";
  if (r > tolerance.warn) return "warning";
  return null;
}

export function severityRank(s: Severity): number {
  return RANK[s];
}

/** True when `s` is at least as serious as `threshold`. */
export function atLeast(s: Severity, threshold: Severity): boolean {
  return RANK[s] >= RANK[threshold];
}
