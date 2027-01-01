import type { Issue } from "../types.js";
import type { RunReport } from "./types.js";

/**
 * The CSS fixes of a check's issues as one stylesheet, one rule per element, in the order the issues
 * come. A later fix of the same property for the same element wins, as it would in CSS. Accepted
 * issues are left out, since they are differences agreed on.
 */
export function cssFixSheet(issues: readonly Issue[]): string {
  const rules = new Map<string, { layer?: string; props: Map<string, string> }>();
  for (const issue of issues) {
    if (!issue.cssFix || !issue.elementSelector || issue.accepted) continue;
    const decl = /^\s*([a-z-]+)\s*:\s*(.+?);?\s*$/i.exec(issue.cssFix);
    if (!decl) continue;
    const rule = rules.get(issue.elementSelector) ?? { layer: issue.designNodeName, props: new Map<string, string>() };
    rule.props.set(decl[1]!.toLowerCase(), decl[2]!);
    rules.set(issue.elementSelector, rule);
  }
  const out: string[] = [];
  for (const [selector, rule] of rules) {
    // Layer names are the designer's text: kept out of the comment's end marker
    if (rule.layer) out.push(`/* ${rule.layer.replace(/\*\//g, "* /")} */`);
    out.push(`${selector} {`);
    for (const [prop, value] of rule.props) out.push(`  ${prop}: ${value};`);
    out.push("}", "");
  }
  return out.join("\n").trimEnd() + (out.length ? "\n" : "");
}

/** fixes.css: the CSS fixes of every check, one section per check */
export function toCssFixes(run: RunReport): string {
  const parts = [
    "/* PixelCheck: CSS with the design's values, per element. A starting point: check each rule against",
    "   your stylesheet before you use it. Selectors are the ones PixelCheck found on the page. */",
  ];
  for (const check of run.checks) {
    const sheet = cssFixSheet(check.issues);
    if (!sheet) continue;
    parts.push("", `/* ── ${check.name.replace(/\*\//g, "* /")} (${check.url.replace(/\*\//g, "* /")}) ── */`, "", sheet.trimEnd());
  }
  return parts.join("\n") + "\n";
}
