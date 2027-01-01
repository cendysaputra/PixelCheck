import type { Issue } from "../types.js";
import type { RunReport } from "./types.js";

/** What a baseline run says about one check: how many of today's issues are new, and how many it had that are gone */
export interface BaselineCheck {
  newIssues: number;
  fixed: number;
}

export interface BaselineSummary {
  /** Where the earlier report came from, for the reader */
  file: string;
  generatedAt?: string;
  newIssues: number;
  fixed: number;
  /** Checks that were not in the earlier report; all their issues count as new */
  newChecks: string[];
}

/**
 * Identity of an issue across runs: its kind and the layer (or the page, for the pixel diff). The
 * message and values are left out, since "12px" becoming "11px" is the same problem, not a new one.
 */
export function issueKey(issue: Pick<Issue, "kind" | "designNodeId" | "designNodeName">): string {
  return `${issue.kind}|${issue.designNodeId ?? issue.designNodeName ?? "(page)"}`;
}

interface EarlierCheck {
  name?: unknown;
  issues?: unknown;
  error?: unknown;
}

/** Read the parts of an earlier report.json this needs; anything else in it is ignored */
export function readBaseline(json: unknown): Map<string, Set<string>> | null {
  if (!json || typeof json !== "object" || !Array.isArray((json as { checks?: unknown }).checks)) return null;
  const out = new Map<string, Set<string>>();
  for (const check of (json as { checks: EarlierCheck[] }).checks) {
    // A check that could not run last time says nothing about which issues it had
    if (!check || typeof check.name !== "string" || check.error || !Array.isArray(check.issues)) continue;
    const keys = new Set<string>();
    for (const i of check.issues as Array<Partial<Issue>>) if (i && typeof i.kind === "string") keys.add(issueKey(i as Issue));
    out.set(check.name, keys);
  }
  return out;
}

/**
 * Mark each issue that the earlier run did not have as new, and count per check the earlier issues
 * that are gone. Returns a new report; the input is left as it was.
 */
export function applyBaseline(run: RunReport, earlier: Map<string, Set<string>>, file: string, generatedAt?: string): RunReport {
  let newTotal = 0;
  let fixedTotal = 0;
  const newChecks: string[] = [];
  const checks = run.checks.map((check) => {
    const before = earlier.get(check.name);
    if (check.error || !before) {
      if (!check.error) {
        newChecks.push(check.name);
        newTotal += check.issues.length;
      }
      return check.error ? check : { ...check, issues: check.issues.map((i) => ({ ...i, isNew: true })), baseline: { newIssues: check.issues.length, fixed: 0 } };
    }
    const now = new Set(check.issues.map(issueKey));
    const issues = check.issues.map((i) => ({ ...i, isNew: !before.has(issueKey(i)) }));
    const newIssues = issues.filter((i) => i.isNew).length;
    const fixed = [...before].filter((k) => !now.has(k)).length;
    newTotal += newIssues;
    fixedTotal += fixed;
    return { ...check, issues, baseline: { newIssues, fixed } };
  });
  return { ...run, checks, baseline: { file, generatedAt, newIssues: newTotal, fixed: fixedTotal, newChecks } };
}
