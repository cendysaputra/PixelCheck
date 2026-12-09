import type { Tolerance } from "../config/types.js";
import type { Severity } from "../types.js";

const RANK: Record<Severity, number> = { info: 1, warning: 2, error: 3 };

/** Classify by tolerance */
export function classify(delta: number, tolerance: Tolerance): Severity | null {
  const d = Math.abs(delta);
  // Round float noise
  const r = Math.round(d * 1000) / 1000;
  if (r > tolerance.error) return "error";
  if (r > tolerance.warn) return "warning";
  return null;
}

export function severityRank(s: Severity): number {
  return RANK[s];
}

/** Severity threshold check */
export function atLeast(s: Severity, threshold: Severity): boolean {
  return RANK[s] >= RANK[threshold];
}
