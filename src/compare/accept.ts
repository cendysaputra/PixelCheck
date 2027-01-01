import type { Issue, IssueKind } from "../types.js";
import { globToRegExp } from "../util/glob.js";

/** A difference the team has decided to keep, by layer name (with *) and/or issue kind */
export interface AcceptedIssue {
  layer?: string;
  kind?: IssueKind;
  /** Why it is kept, shown in the reports */
  reason?: string;
}

/**
 * Lower accepted issues to info, with the reason in the message, so they stay visible in the reports
 * but no longer fail the run or lower the score.
 */
export function applyAccepted(issues: Issue[], accepted: readonly AcceptedIssue[] | undefined): Issue[] {
  if (!accepted || accepted.length === 0) return issues;
  const rules = accepted.map((a) => ({ ...a, pattern: a.layer === undefined ? null : globToRegExp(a.layer) }));
  return issues.map((issue) => {
    const rule = rules.find(
      (r) => (r.kind === undefined || r.kind === issue.kind) && (r.pattern === null || (issue.designNodeName !== undefined && r.pattern.test(issue.designNodeName))),
    );
    if (!rule) return issue;
    return { ...issue, severity: "info", accepted: true, message: `${issue.message} (accepted${rule.reason ? `: ${rule.reason}` : ""})` };
  });
}
