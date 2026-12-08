import type { Tolerances } from "../../config/types.js";
import type { Issue, IssueKind, Match, Rect, Severity } from "../../types.js";

export interface RuleContext {
  tolerances: Tolerances;
}

export type Rule = (match: Match, ctx: RuleContext) => Issue[];

/** Build an issue that points at both sides of a match. */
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
