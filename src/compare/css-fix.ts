import type { Issue } from "../types.js";
import { formatPx } from "../util/units.js";

const px = (value: Issue["expected"]) => (typeof value === "number" ? formatPx(value) : value);

/**
 * The CSS declaration that would give the design's value, for issues where one property decides it:
 * "font-size: 18px", "padding: 16px 24px 16px 24px". Left out where the fix is not one declaration
 * (position, spacing between neighbours, missing layers) or the design value is not known.
 */
export function cssFix(issue: Pick<Issue, "kind" | "expected" | "message">): string | undefined {
  const want = issue.expected;
  if (want === undefined || want === "") return undefined;
  switch (issue.kind) {
    case "color":
      return `color: ${want};`;
    case "background":
      return typeof want === "string" && want.startsWith("#") ? `background-color: ${want};` : undefined;
    case "font-size":
    case "line-height":
    case "letter-spacing":
      return `${issue.kind}: ${px(want)};`;
    case "font-weight":
      return `font-weight: ${want};`;
    case "font-family":
      return typeof want === "string" ? `font-family: ${/[\s,]/.test(want) ? `"${want}"` : want};` : undefined;
    case "font-style":
      return want === "italic" || want === "normal" ? `font-style: ${want};` : undefined;
    case "text-transform":
      if (want === "small-caps") return "font-variant-caps: small-caps;";
      return typeof want === "string" && /^(none|uppercase|lowercase|capitalize)$/.test(want) ? `text-transform: ${want};` : undefined;
    case "text-align":
      return `text-align: ${want};`;
    case "text-decoration":
      return typeof want === "string" && /^(none|underline|line-through)$/.test(want) ? `text-decoration: ${want};` : undefined;
    case "radius":
      return `border-radius: ${px(want)};`;
    // Padding, gaps, borders and shadows get their fix from their own rules, which know the border,
    // the layout direction and the design's whole shadow
    default:
      return undefined;
  }
}
