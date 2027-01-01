import { backgroundRule, textColorRule } from "./color.js";
import { borderRule, gapRule, paddingRule, radiusRule, shadowRule } from "./box-style.js";
import { blurryImageRule, brokenImageRule, clippedTextRule, stretchedImageRule, textContentRule } from "./content.js";
import type { Rule } from "./context.js";
import { positionRule, sizeRule } from "./geometry.js";
import { typographyRule } from "./typography.js";

export { missingIssues } from "./content.js";
export { siblingSpacingIssues } from "./spacing.js";
export type { Rule, RuleContext } from "./context.js";

/** Rules for icons: where they sit and how big they are */
export const ICON_RULES: Rule[] = [positionRule, sizeRule];

/** Pair rules order */
export const PAIR_RULES: Rule[] = [
  textContentRule,
  clippedTextRule,
  typographyRule,
  textColorRule,
  backgroundRule,
  positionRule,
  sizeRule,
  paddingRule,
  gapRule,
  radiusRule,
  borderRule,
  shadowRule,
  brokenImageRule,
  stretchedImageRule,
  blurryImageRule,
];
