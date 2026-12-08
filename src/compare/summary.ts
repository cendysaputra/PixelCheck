import type { Issue, IssueKind, Severity } from "../types.js";

export interface Summary {
  errors: number;
  warnings: number;
  infos: number;
  byKind: Partial<Record<IssueKind, number>>;
  /** Design layers that could be compared (text and visible boxes). */
  layers: number;
  matched: number;
  /** 0-100: share of compared layers without any error or warning. */
  score: number;
}

export function summarize(issues: Issue[], layers: number, matched: number): Summary {
  const count = (s: Severity) => issues.filter((i) => i.severity === s).length;
  const byKind: Partial<Record<IssueKind, number>> = {};
  for (const i of issues) byKind[i.kind] = (byKind[i.kind] ?? 0) + 1;
  const flagged = new Set(issues.filter((i) => i.severity !== "info" && i.designNodeId).map((i) => i.designNodeId));
  const clean = Math.max(0, layers - flagged.size);
  return {
    errors: count("error"),
    warnings: count("warning"),
    infos: count("info"),
    byKind,
    layers,
    matched,
    score: layers === 0 ? 100 : Math.round((clean / layers) * 100),
  };
}
