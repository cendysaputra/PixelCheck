import type { Issue, IssueKind, Severity } from "../types.js";

export interface Summary {
  errors: number;
  warnings: number;
  infos: number;
  byKind: Partial<Record<IssueKind, number>>;
  /** Comparable layer count */
  layers: number;
  matched: number;
  /** Clean layer percentage */
  score: number;
}

export function summarize(issues: Issue[], layers: number, matched: number): Summary {
  const count = (s: Severity) => issues.filter((i) => i.severity === s).length;
  const byKind: Partial<Record<IssueKind, number>> = {};
  for (const i of issues) byKind[i.kind] = (byKind[i.kind] ?? 0) + 1;
  const flagged = new Set(issues.filter((i) => i.severity !== "info" && i.designNodeId).map((i) => i.designNodeId));
  // An issue without a layer (the pixel diff of the whole page) still means the page is not clean
  const pageWide = issues.some((i) => i.severity !== "info" && !i.designNodeId);
  const clean = Math.max(0, layers - flagged.size - (pageWide && flagged.size === 0 ? 1 : 0));
  return {
    errors: count("error"),
    warnings: count("warning"),
    infos: count("info"),
    byKind,
    layers,
    matched,
    score: score(clean, layers),
  };
}

/** Share of clean layers; 100 only when every layer is clean, so a failing page of 300 layers never reads 100 */
function score(clean: number, layers: number): number {
  if (layers === 0) return 100;
  const pct = Math.round((clean / layers) * 100);
  return clean < layers ? Math.min(pct, 99) : pct;
}
