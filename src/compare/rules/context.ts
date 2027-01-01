import type { Tolerances } from "../../config/types.js";
import type { Issue, IssueKind, Match, Rect, RGBA, Severity } from "../../types.js";

export interface RuleContext {
  tolerances: Tolerances;
  /** What shows behind each side of a pair, so see-through colours are judged as they look */
  backdrop?: (match: Match, side: "design" | "page", own: boolean) => RGBA;
}

export type Rule = (match: Match, ctx: RuleContext) => Issue[];

/** Compared page box */
export function pageBox(match: Match): Rect {
  return match.design.type === "text" ? (match.element.textBox ?? match.element.box) : match.element.box;
}

/** Build match issue */
export function issueFor(
  match: Match,
  kind: IssueKind,
  severity: Severity,
  message: string,
  extra: { expected?: string | number; actual?: string | number; delta?: number; box?: Rect } = {},
): Issue {
  return {
    kind,
    severity,
    message,
    designNodeId: match.design.id,
    designNodeName: match.design.name,
    elementSelector: match.element.selector,
    box: extra.box ?? match.element.box,
    ...(extra.expected !== undefined ? { expected: extra.expected } : {}),
    ...(extra.actual !== undefined ? { actual: extra.actual } : {}),
    ...(extra.delta !== undefined ? { delta: Math.round(extra.delta * 100) / 100 } : {}),
  };
}
