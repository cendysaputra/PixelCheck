import type { Issue, RGBA } from "../../types.js";
import { flatten, toHex } from "../../util/color.js";
import { colorDistance } from "../../util/delta-e.js";
import { classify } from "../severity.js";
import { issueFor, pageBox, type Rule } from "./context.js";

/** Apply layer opacity */
function withOpacity(color: RGBA, opacity: number | undefined): RGBA {
  return opacity === undefined ? color : { ...color, a: color.a * opacity };
}

function describe(color: RGBA): string {
  return toHex(flatten(color)).toUpperCase();
}

/** Text colour rule */
export const textColorRule: Rule = (match, { tolerances }) => {
  const { design, element } = match;
  if (design.type !== "text" || !design.color || !element.color || design.mixedStyle?.includes("color")) return [];
  const want = withOpacity(design.color, design.opacity);
  const got = withOpacity(element.color, element.opacity);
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

/** Background fill rule */
export const backgroundRule: Rule = (match, { tolerances }) => {
  const { design, element } = match;
  if (design.type === "text" || !design.background) return [];
  const want = withOpacity(design.background, design.opacity);
  if (!element.background) {
    if (want.a < 0.05) return [];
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
  const got = withOpacity(element.background, element.opacity);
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
