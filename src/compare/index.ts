export { backdrops, compareDesign, type CompareInput, type CompareResult, foldInheritedShifts, withStyleName } from "./engine.js";
export { applyAccepted } from "./accept.js";
export { ICON_RULES, missingIssues, PAIR_RULES, siblingSpacingIssues } from "./rules/index.js";
export { textOverlapIssues } from "./rules/overlap.js";
export { atLeast, classify, severityRank } from "./severity.js";
export { summarize, type Summary } from "./summary.js";
export { visualDiff, visualIssue, type VisualOptions, type VisualResult } from "./visual.js";
