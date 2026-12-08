import type { PixelCheckConfig } from "../config/types.js";
import { type MatchOptions, matchDesignToPage } from "../match/matcher.js";
import type { DesignNode, Issue, Match, PageElement } from "../types.js";
import { missingIssues, PAIR_RULES, siblingSpacingIssues } from "./rules/index.js";
import { severityRank } from "./severity.js";
import { type Summary, summarize } from "./summary.js";

export interface CompareInput {
  design: DesignNode[];
  elements: PageElement[];
  config: Pick<PixelCheckConfig, "tolerances" | "disabledRules">;
  match?: MatchOptions;
}

export interface CompareResult {
  issues: Issue[];
  matches: Match[];
  unmatched: DesignNode[];
  summary: Summary;
}

/** Match design layers to page elements and run every rule. */
export function compareDesign(input: CompareInput): CompareResult {
  const { matches, unmatched } = matchDesignToPage(input.design, input.elements, input.match);
  const ctx = { tolerances: input.config.tolerances };

  let issues: Issue[] = [];
  for (const m of matches) {
    for (const rule of PAIR_RULES) issues.push(...rule(m, ctx));
  }
  issues.push(...siblingSpacingIssues(matches, input.config.tolerances));
  issues.push(...missingIssues(unmatched));

  const disabled = new Set(input.config.disabledRules);
  issues = issues.filter((i) => !disabled.has(i.kind));
  issues.sort(
    (a, b) =>
      severityRank(b.severity) - severityRank(a.severity) || (a.box?.y ?? 0) - (b.box?.y ?? 0) || (a.box?.x ?? 0) - (b.box?.x ?? 0),
  );

  const layers = matches.length + unmatched.length;
  return { issues, matches, unmatched, summary: summarize(issues, layers, matches.length) };
}
