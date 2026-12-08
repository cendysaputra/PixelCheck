import type { DesignNode, Issue } from "../../types.js";
import { applyTextTransform, normalizeText, textSimilarity, truncate } from "../../util/text.js";
import { issueFor, type Rule } from "./context.js";

/** Copy that differs from the design (typos, outdated text). */
export const textContentRule: Rule = (match) => {
  const { design, element } = match;
  if (design.type !== "text" || design.text === undefined || element.text === undefined) return [];
  const want = applyTextTransform(design.text, design.textStyle?.textTransform);
  if (normalizeText(want) === normalizeText(element.text)) return [];
  const similarity = textSimilarity(want, element.text);
  return [
    issueFor(match, "text-content", "warning", `Text differs from the design: "${truncate(element.text, 60)}" vs "${truncate(design.text, 60)}".`, {
      expected: design.text,
      actual: element.text,
      delta: Math.round((1 - similarity) * 100),
      box: element.textBox ?? element.box,
    }),
  ];
};

/** Design layers that were not found on the page. Text is an error, boxes a warning. */
export function missingIssues(unmatched: DesignNode[]): Issue[] {
  return unmatched.map((node) => ({
    kind: "missing" as const,
    severity: node.type === "text" ? ("error" as const) : ("warning" as const),
    message:
      node.type === "text"
        ? `Text "${truncate(node.text ?? "", 60)}" from layer "${node.name}" was not found on the page.`
        : `Layer "${node.name}" has no matching element on the page.`,
    designNodeId: node.id,
    designNodeName: node.name,
    expected: node.type === "text" ? node.text : node.name,
    box: node.box,
  }));
}
