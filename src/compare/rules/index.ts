import { backgroundRule, textColorRule } from "./color.js";
import { borderRule, gapRule, paddingRule, radiusRule } from "./box-style.js";
import { textContentRule } from "./content.js";
import type { Rule } from "./context.js";
import { positionRule, sizeRule } from "./geometry.js";
import { typographyRule } from "./typography.js";

export { missingIssues } from "./content.js";
export { siblingSpacingIssues } from "./spacing.js";
export type { Rule, RuleContext } from "./context.js";

/** Rules applied to every matched pair, in report order. */
export const PAIR_RULES: Rule[] = [
  textContentRule,
  typographyRule,
  textColorRule,
  backgroundRule,
  positionRule,
  sizeRule,
  paddingRule,
  gapRule,
  radiusRule,
  borderRule,
];
