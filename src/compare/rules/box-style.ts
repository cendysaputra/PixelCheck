import type { Issue, Padding, Shadow } from "../../types.js";
import { flatten, toHex } from "../../util/color.js";
import { colorDistance } from "../../util/delta-e.js";
import { formatPx } from "../../util/units.js";
import { classify } from "../severity.js";
import { issueFor, type Rule } from "./context.js";

/** Corner radius rule */
export const radiusRule: Rule = (match, { tolerances }) => {
  if (match.design.type === "text") return [];
  const want = match.design.borderRadius ?? 0;
  const got = match.element.borderRadius ?? 0;
  if (want === 0 && got === 0) return [];
  // Cap pill radius
  const cap = Math.min(match.design.box.width, match.design.box.height) / 2;
  const delta = Math.min(got, cap) - Math.min(want, cap);
  const severity = classify(delta, tolerances.radius);
  if (!severity) return [];
  return [
    issueFor(match, "radius", severity, `Corner radius is ${formatPx(got)}, design says ${formatPx(want)}.`, {
      expected: want,
      actual: got,
      delta,
    }),
  ];
};

/** Border rule */
export const borderRule: Rule = (match, { tolerances }) => {
  const { design, element } = match;
  if (design.type === "text") return [];
  const wantWidth = design.borderWidth ?? 0;
  const gotWidth = element.borderWidth ?? 0;
  const issues: Issue[] = [];
  if (wantWidth !== gotWidth) {
    issues.push(
      issueFor(
        match,
        "border",
        wantWidth === 0 || gotWidth === 0 ? "warning" : "info",
        wantWidth === 0
          ? `Has a ${formatPx(gotWidth)} border the design does not have.`
          : gotWidth === 0
            ? `Border of ${formatPx(wantWidth)} is missing.`
            : `Border is ${formatPx(gotWidth)}, design says ${formatPx(wantWidth)}.`,
        { expected: wantWidth, actual: gotWidth, delta: gotWidth - wantWidth },
      ),
    );
  }
  if (wantWidth > 0 && gotWidth > 0 && design.borderColor && element.borderColor) {
    const delta = colorDistance(design.borderColor, element.borderColor);
    const severity = classify(delta, tolerances.color);
    if (severity) {
      const want = toHex(flatten(design.borderColor)).toUpperCase();
      const got = toHex(flatten(element.borderColor)).toUpperCase();
      issues.push(issueFor(match, "border", severity, `Border color is ${got}, design uses ${want}.`, { expected: want, actual: got, delta }));
    }
  }
  return issues;
};

const SIDES: Array<keyof Padding> = ["top", "right", "bottom", "left"];

/**
 * Padding rule. Both sides are compared as the space from the outer edge to the content: on the page
 * that is padding plus border (CSS padding starts inside the border), in Figma the padding, since
 * strokes are drawn over it.
 */
export const paddingRule: Rule = (match, { tolerances }) => {
  const want = match.design.padding;
  const css = match.element.padding;
  if (!want || !css || match.design.type === "text") return [];
  const border = match.element.borderSides;
  const got: Padding = border
    ? { top: css.top + border.top, right: css.right + border.right, bottom: css.bottom + border.bottom, left: css.left + border.left }
    : css;
  const issues: Issue[] = [];
  const off = SIDES.filter((side) => classify(got[side] - want[side], tolerances.padding));
  if (off.length === 0) return [];
  const worst = Math.max(...off.map((s) => Math.abs(got[s] - want[s])));
  const severity = classify(worst, tolerances.padding) ?? "warning";
  const fmt = (p: Padding) => SIDES.map((s) => formatPx(p[s])).join(" ");
  issues.push(
    issueFor(match, "padding", severity, `Padding ${off.join("/")} is off: ${fmt(got)}${border ? " (with the border)" : ""} vs design ${fmt(want)}.`, {
      expected: fmt(want),
      actual: fmt(got),
      delta: worst,
    }),
  );
  return issues;
};

/** Gap rule */
export const gapRule: Rule = (match, { tolerances }) => {
  const want = match.design.itemSpacing;
  const got = match.element.gap;
  if (want === undefined || got === undefined || match.design.type === "text") return [];
  // A vertical stack in Figma built as a row on the page (or the other way round) has its gap on the
  // other axis; the spacing between the items themselves is still compared
  const direction = match.element.flexDirection;
  if (match.design.layoutMode && match.design.layoutMode !== "none" && direction) {
    const pageVertical = direction.startsWith("column");
    if ((match.design.layoutMode === "vertical") !== pageVertical) return [];
  }
  const delta = got - want;
  const severity = classify(delta, tolerances.spacing);
  if (!severity) return [];
  return [
    issueFor(match, "spacing", severity, `Gap between items is ${formatPx(got)}, design says ${formatPx(want)}.`, {
      expected: want,
      actual: got,
      delta,
    }),
  ];
};

/** Drop shadow rule: one side has a shadow the other lacks, or the shadow sits or spreads differently */
export const shadowRule: Rule = (match) => {
  const { design, element } = match;
  if (design.type === "text") return [];
  const want = design.shadow;
  const got = element.shadow;
  if (!want && !got) return [];
  const fmt = (s: Shadow) => `${formatPx(s.x)} ${formatPx(s.y)} ${formatPx(s.blur)}`;
  if (want && !got) return [issueFor(match, "shadow", "warning", "Drop shadow from the design is missing.", { expected: fmt(want), actual: "none" })];
  if (got && !want) return [issueFor(match, "shadow", "warning", "Has a drop shadow the design does not have.", { expected: "none", actual: fmt(got) })];
  const delta = Math.max(Math.abs(got!.x - want!.x), Math.abs(got!.y - want!.y), Math.abs(got!.blur - want!.blur));
  if (delta <= 4) return [];
  return [issueFor(match, "shadow", "info", `Drop shadow is ${fmt(got!)}, design says ${fmt(want!)} (x, y, blur).`, { expected: fmt(want!), actual: fmt(got!), delta })];
};
