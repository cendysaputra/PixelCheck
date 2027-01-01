import type { PixelCheckConfig } from "../config/types.js";
import { type MatchOptions, matchDesignToPage } from "../match/matcher.js";
import type { DesignNode, Issue, Match, PageElement, RGBA } from "../types.js";
import { flatten } from "../util/color.js";
import { pageBox, type RuleContext } from "./rules/context.js";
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
  const ctx = { tolerances: input.config.tolerances, backdrop: backdrops(input.design, input.elements) };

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

const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

/**
 * The colour behind a layer or element: the fills of its ancestors laid over one another on white.
 * With own, the layer's or element's own fill counts too (text sits on its own button's fill).
 */
export function backdrops(design: DesignNode[], elements: PageElement[]): NonNullable<RuleContext["backdrop"]> {
  const nodes = new Map(design.map((n) => [n.id, n]));
  const els = new Map(elements.map((e) => [e.id, e]));
  const memo = new Map<string, RGBA>();
  const under = <T extends { parentId: string | null; background?: RGBA }>(key: string, item: T | undefined, parentOf: (id: string) => T | undefined, seen = 0): RGBA => {
    if (!item || seen > 100) return WHITE;
    const hit = memo.get(key);
    if (hit) return hit;
    const parent = item.parentId ? parentOf(item.parentId) : undefined;
    const behind = parent ? under(`${key.slice(0, 2)}${item.parentId}`, parent, parentOf, seen + 1) : WHITE;
    const value = item.background ? flatten(item.background, behind) : behind;
    memo.set(key, value);
    return value;
  };
  return (match, side, own) => {
    if (side === "design") {
      const n = match.design;
      const parent = n.parentId ? nodes.get(n.parentId) : undefined;
      const behind = parent ? under(`d:${parent.id}`, parent, (id) => nodes.get(id)) : WHITE;
      return own && n.background ? flatten(n.background, behind) : behind;
    }
    const e = match.element;
    const parent = e.parentId ? els.get(e.parentId) : undefined;
    const behind = parent ? under(`p:${parent.id}`, parent, (id) => els.get(id)) : WHITE;
    return own && e.background ? flatten(e.background, behind) : behind;
  };
}

/**
 * A section that is 40px too low moves everything inside it by 40px. Reporting each of those layers
 * buries the one real problem, so a position issue is dropped when the layer moved together with a paired
 * ancestor whose own position issue is reported, and that ancestor's issue says how many layers moved with it.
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
  const depth = (m: Match) => {
    let d = 0;
    for (let up = pairedAncestor(m); up; up = pairedAncestor(up)) d++;
    return d;
  };
  // Ancestors first, so a layer is only folded into an ancestor whose own issue is still reported.
  // Otherwise a chain where each layer drifts a little more than its parent drops every issue.
  const order = issues
    .map((issue, index) => ({ issue, index, match: issue.kind === "position" && issue.designNodeId ? byDesign.get(issue.designNodeId) : undefined }))
    .sort((a, b) => (a.match ? depth(a.match) : -1) - (b.match ? depth(b.match) : -1) || a.index - b.index);
  const reported = new Map<string, number>(); // design id -> severity rank of its reported issue
  const dropped = new Set<number>();
  const movedWith = new Map<string, number>();
  for (const { issue, index, match: m } of order) {
    if (!m) continue;
    const own = offset(m);
    let top: Match | undefined;
    for (let up = pairedAncestor(m); up; up = pairedAncestor(up)) {
      const o = offset(up);
      const rank = reported.get(up.design.id);
      // An error is never folded into a warning: the run must still fail
      if (rank !== undefined && rank >= severityRank(issue.severity) && Math.max(Math.abs(own.dx - o.dx), Math.abs(own.dy - o.dy)) <= tolerancePx) top = up;
    }
    if (top) {
      dropped.add(index);
      movedWith.set(top.design.id, (movedWith.get(top.design.id) ?? 0) + 1);
    } else {
      reported.set(issue.designNodeId!, severityRank(issue.severity));
    }
  }
  const kept = issues.filter((_, index) => !dropped.has(index));
  return kept.map((issue) => {
    const n = issue.kind === "position" && issue.designNodeId ? movedWith.get(issue.designNodeId) : undefined;
    return n ? { ...issue, message: `${issue.message} ${n} layer${n === 1 ? "" : "s"} inside moved with it.` } : issue;
  });
}
