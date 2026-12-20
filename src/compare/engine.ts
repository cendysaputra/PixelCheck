import type { PixelCheckConfig } from "../config/types.js";
import { type MatchOptions, matchDesignToPage } from "../match/matcher.js";
import type { DesignNode, Issue, Match, PageElement } from "../types.js";
import { pageBox } from "./rules/context.js";
import { missingIssues, PAIR_RULES, siblingSpacingIssues } from "./rules/index.js";
import { severityRank } from "./severity.js";
import { type Summary, summarize } from "./summary.js";

export interface CompareInput {
  design: DesignNode[];
  elements: PageElement[];
  config: Pick<PixelCheckConfig, "tolerances" | "disabledRules"> & Partial<Pick<PixelCheckConfig, "severity">>;
  match?: MatchOptions;
}

export interface CompareResult {
  issues: Issue[];
  matches: Match[];
  unmatched: DesignNode[];
  summary: Summary;
}

/** Match and compare */
export function compareDesign(input: CompareInput): CompareResult {
  const { matches, unmatched } = matchDesignToPage(input.design, input.elements, input.match);
  const ctx = { tolerances: input.config.tolerances };

  let issues: Issue[] = [];
  for (const m of matches) {
    for (const rule of PAIR_RULES) issues.push(...rule(m, ctx));
  }
  issues = foldInheritedShifts(issues, matches, input.design, input.config.tolerances.position.warn);
  issues.push(...siblingSpacingIssues(matches, input.config.tolerances));
  issues.push(...missingIssues(unmatched));

  const disabled = new Set(input.config.disabledRules);
  const severity = input.config.severity ?? {};
  issues = issues.filter((i) => !disabled.has(i.kind)).map((i) => (severity[i.kind] ? { ...i, severity: severity[i.kind]! } : i));
  issues.sort(
    (a, b) =>
      severityRank(b.severity) - severityRank(a.severity) || (a.box?.y ?? 0) - (b.box?.y ?? 0) || (a.box?.x ?? 0) - (b.box?.x ?? 0),
  );

  const layers = matches.length + unmatched.length;
  return { issues, matches, unmatched, summary: summarize(issues, layers, matches.length) };
}

/**
 * A section that is 40px too low moves everything inside it by 40px. Reporting each of those layers
 * buries the one real problem, so a position issue is dropped when the layer sits where it should
 * relative to its nearest paired ancestor, and that ancestor's own issue says how many layers moved with it.
 */
export function foldInheritedShifts(issues: Issue[], matches: Match[], design: DesignNode[], tolerancePx: number): Issue[] {
  const byDesign = new Map(matches.map((m) => [m.design.id, m]));
  const nodes = new Map(design.map((n) => [n.id, n]));
  const offset = (m: Match) => {
    const got = pageBox(m);
    return { dx: got.x - m.design.box.x, dy: got.y - m.design.box.y };
  };
  const pairedAncestor = (m: Match): Match | undefined => {
    let id = m.design.parentId;
    while (id) {
      const hit = byDesign.get(id);
      if (hit) return hit;
      id = nodes.get(id)?.parentId ?? null;
    }
    return undefined;
  };
  const movedWith = new Map<string, number>();
  const kept = issues.filter((issue) => {
    if (issue.kind !== "position" || !issue.designNodeId) return true;
    const m = byDesign.get(issue.designNodeId);
    const parent = m && pairedAncestor(m);
    if (!m || !parent) return true;
    const own = offset(m);
    const inherited = offset(parent);
    const relative = Math.max(Math.abs(own.dx - inherited.dx), Math.abs(own.dy - inherited.dy));
    if (relative > tolerancePx) return true;
    // Count it against the outermost ancestor that is itself off
    let top = parent;
    for (let up = pairedAncestor(top); up; up = pairedAncestor(up)) {
      const o = offset(up);
      if (Math.max(Math.abs(own.dx - o.dx), Math.abs(own.dy - o.dy)) <= tolerancePx) top = up;
    }
    movedWith.set(top.design.id, (movedWith.get(top.design.id) ?? 0) + 1);
    return false;
  });
  return kept.map((issue) => {
    const n = issue.kind === "position" && issue.designNodeId ? movedWith.get(issue.designNodeId) : undefined;
    return n ? { ...issue, message: `${issue.message} ${n} layer${n === 1 ? "" : "s"} inside moved with it.` } : issue;
  });
}
