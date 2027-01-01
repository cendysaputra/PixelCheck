import type { Issue, RGBA } from "../../types.js";
import { flatten, toHex } from "../../util/color.js";
import { colorDistance } from "../../util/delta-e.js";
import { classify } from "../severity.js";
import { issueFor, pageBox, type Rule } from "./context.js";

/** Apply layer opacity */
function withOpacity(color: RGBA, opacity: number | undefined): RGBA {
  return opacity === undefined ? color : { ...color, a: color.a * opacity };
}

/** A see-through colour as it looks over its backdrop; opaque colours and a missing backdrop are left alone */
function onto(color: RGBA, backdrop: RGBA | undefined): RGBA {
  return color.a >= 1 || !backdrop ? color : flatten(color, backdrop);
}

function describe(color: RGBA): string {
  return toHex(flatten(color)).toUpperCase();
}

/** Text colour rule */
export const textColorRule: Rule = (match, { tolerances, backdrop }) => {
  const { design, element } = match;
  if (design.type !== "text" || !design.color || !element.color || design.mixedStyle?.includes("color")) return [];
  // See-through text is judged over what is behind it on each side, not over white
  const want = onto(withOpacity(design.color, design.opacity), backdrop?.(match, "design", true));
  const got = onto(withOpacity(element.color, element.opacity), backdrop?.(match, "page", true));
  const delta = colorDistance(want, got);
  const severity = classify(delta, tolerances.color);
  if (!severity) return [];
  return [
    issueFor(match, "color", severity, `Text color is ${describe(got)}, design uses ${describe(want)} (ΔE ${delta.toFixed(1)}).`, {
      expected: describe(want),
      actual: describe(got),
      delta,
      box: pageBox(match),
    }),
  ];
};

/** A Figma gradient fill: the page should paint a gradient too (its colours are for a person to judge) */
function gradientIssues(match: Parameters<Rule>[0]): Issue[] {
  const { element } = match;
  if (element.backgroundImage) return [];
  const actual = element.background ? describe(element.background) : "transparent";
  return [
    issueFor(
      match,
      "background",
      "warning",
      element.background ? `Background is a flat ${actual}, design fills it with a gradient.` : "Background is transparent, design fills it with a gradient.",
      { expected: "gradient", actual },
    ),
  ];
}

/** Background fill rule */
export const backgroundRule: Rule = (match, { tolerances, backdrop }) => {
  const { design, element } = match;
  if (design.type !== "text" && design.gradient && !design.background) return gradientIssues(match);
  if (design.type === "text" || !design.background) return [];
  const raw = withOpacity(design.background, design.opacity);
  const want = onto(raw, backdrop?.(match, "design", false));
  if (!element.background) {
    // A nearly clear fill looks like no fill; and a see-through one may match what the page shows behind
    if (raw.a < 0.05) return [];
    if (raw.a < 1 && backdrop && colorDistance(want, backdrop(match, "page", false)) <= tolerances.color.warn) return [];
    if (element.backgroundImage) {
      // A gradient or image may well show the design colour; a person has to look
      return [
        issueFor(
          match,
          "background",
          "info",
          `Background is a ${element.backgroundImage === "gradient" ? "gradient" : "background image"}, design fills it with ${describe(want)}.`,
          { expected: describe(want), actual: element.backgroundImage },
        ),
      ];
    }
    return [
      issueFor(match, "background", "warning", `Background is transparent, design fills it with ${describe(want)}.`, {
        expected: describe(want),
        actual: "transparent",
      }),
    ];
  }
  const got = onto(withOpacity(element.background, element.opacity), backdrop?.(match, "page", false));
  const delta = colorDistance(want, got);
  const severity = classify(delta, tolerances.color);
  const issues: Issue[] = [];
  if (severity) {
    issues.push(
      issueFor(match, "background", severity, `Background is ${describe(got)}, design uses ${describe(want)} (ΔE ${delta.toFixed(1)}).`, {
        expected: describe(want),
        actual: describe(got),
        delta,
      }),
    );
  }
  return issues;
};
