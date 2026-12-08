import type { Issue, Padding } from "../../types.js";
import { flatten, toHex } from "../../util/color.js";
import { colorDistance } from "../../util/delta-e.js";
import { formatPx } from "../../util/units.js";
import { classify } from "../severity.js";
import { issueFor, type Rule } from "./context.js";

/** Corner radius of box layers. */
export const radiusRule: Rule = (match, { tolerances }) => {
  if (match.design.type === "text") return [];
  const want = match.design.borderRadius ?? 0;
  const got = match.element.borderRadius ?? 0;
  if (want === 0 && got === 0) return [];
  // A 9999px pill and a 26px radius on a 52px tall button look the same.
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

/** Border width and color. */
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

/** Padding of auto-layout frames compared with the element's CSS padding. */
export const paddingRule: Rule = (match, { tolerances }) => {
  const want = match.design.padding;
  const got = match.element.padding;
  if (!want || !got || match.design.type === "text") return [];
  const issues: Issue[] = [];
  const off = SIDES.filter((side) => classify(got[side] - want[side], tolerances.padding));
  if (off.length === 0) return [];
  const worst = Math.max(...off.map((s) => Math.abs(got[s] - want[s])));
  const severity = classify(worst, tolerances.padding) ?? "warning";
  const fmt = (p: Padding) => SIDES.map((s) => formatPx(p[s])).join(" ");
  issues.push(
    issueFor(match, "padding", severity, `Padding ${off.join("/")} is off: ${fmt(got)} vs design ${fmt(want)}.`, {
      expected: fmt(want),
      actual: fmt(got),
      delta: worst,
    }),
  );
  return issues;
};

/** Auto-layout item spacing compared with CSS gap, when the element uses flex or grid. */
export const gapRule: Rule = (match, { tolerances }) => {
  const want = match.design.itemSpacing;
  const got = match.element.gap;
  if (want === undefined || got === undefined || match.design.type === "text") return [];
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
