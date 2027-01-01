import type { Issue, Padding, Shadow } from "../../types.js";
import { flatten, toHex } from "../../util/color.js";
import { colorDistance } from "../../util/delta-e.js";
import { formatPx } from "../../util/units.js";
import { classify } from "../severity.js";
import { issueFor, type Rule } from "./context.js";

const CORNERS = ["top-left", "top-right", "bottom-right", "bottom-left"] as const;

/** Corner radius rule */
export const radiusRule: Rule = (match, { tolerances }) => {
  if (match.design.type === "text") return [];
  const want = match.design.borderRadius ?? 0;
  const got = match.element.borderRadius ?? 0;
  if (want === 0 && got === 0) return [];
  // Cap pill radius
  const cap = Math.min(match.design.box.width, match.design.box.height) / 2;
  // A card with only its top corners round (or a tab) is told apart corner by corner
  if (match.design.cornerRadii || match.element.cornerRadii) {
    const w = match.design.cornerRadii ?? [want, want, want, want];
    const g = match.element.cornerRadii ?? [got, got, got, got];
    const off = CORNERS.map((name, i) => ({ name, delta: Math.min(g[i]!, cap) - Math.min(w[i]!, cap) })).filter((c) => classify(c.delta, tolerances.radius));
    if (off.length === 0) return [];
    const worst = off.reduce((a, b) => (Math.abs(b.delta) > Math.abs(a.delta) ? b : a));
    const fmt = (r: readonly number[]) => r.map((n) => formatPx(n)).join(" ");
    return [
      issueFor(match, "radius", classify(worst.delta, tolerances.radius)!, `Corner radius ${off.map((c) => c.name).join(", ")} is off: ${fmt(g)} vs design ${fmt(w)}.`, {
        expected: fmt(w),
        actual: fmt(g),
        delta: worst.delta,
      }),
    ];
  }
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

const SIDES: Array<keyof Padding> = ["top", "right", "bottom", "left"];

function isUneven(sides: Padding | undefined): boolean {
  return Boolean(sides) && new Set(SIDES.map((s) => sides![s])).size > 1;
}

/** Border rule */
export const borderRule: Rule = (match, { tolerances }) => {
  const { design, element } = match;
  if (design.type === "text") return [];
  const wantWidth = design.borderWidth ?? 0;
  const gotWidth = element.borderWidth ?? 0;
  const issues: Issue[] = [];
  // A divider drawn as a bottom border only is told apart side by side
  if (wantWidth > 0 && gotWidth > 0 && (design.borderSides || isUneven(element.borderSides))) {
    const w = design.borderSides ?? { top: wantWidth, right: wantWidth, bottom: wantWidth, left: wantWidth };
    const g = element.borderSides ?? { top: gotWidth, right: gotWidth, bottom: gotWidth, left: gotWidth };
    const off = SIDES.filter((side) => Math.abs(g[side] - w[side]) >= 0.5);
    if (off.length > 0) {
      const fmt = (p: Padding) => SIDES.map((s) => formatPx(p[s])).join(" ");
      const lost = off.some((side) => (g[side] === 0) !== (w[side] === 0));
      issues.push({
        ...issueFor(match, "border", lost ? "warning" : "info", `Border ${off.join("/")} is off: ${fmt(g)} vs design ${fmt(w)} (top right bottom left).`, {
          expected: fmt(w),
          actual: fmt(g),
          delta: Math.max(...off.map((side) => Math.abs(g[side] - w[side]))),
        }),
        cssFix: `border-width: ${fmt(w)};`,
      });
    }
  } else if (wantWidth !== gotWidth) {
    const colour = design.borderColor ? toHex(flatten(design.borderColor)).toUpperCase() : undefined;
    const fix = wantWidth === 0 ? "border: none;" : gotWidth === 0 && colour ? `border: ${formatPx(wantWidth)} solid ${colour};` : `border-width: ${formatPx(wantWidth)};`;
    issues.push({
      ...issueFor(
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
      cssFix: fix,
    });
  }
  if (wantWidth > 0 && gotWidth > 0 && design.borderColor && element.borderColor) {
    const delta = colorDistance(design.borderColor, element.borderColor);
    const severity = classify(delta, tolerances.color);
    if (severity) {
      const want = toHex(flatten(design.borderColor)).toUpperCase();
      const got = toHex(flatten(element.borderColor)).toUpperCase();
      issues.push({ ...issueFor(match, "border", severity, `Border color is ${got}, design uses ${want}.`, { expected: want, actual: got, delta }), cssFix: `border-color: ${want};` });
    }
  }
  return issues;
};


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
  // The CSS padding that gives the design's space inside the border
  const cssPadding = border
    ? SIDES.map((s) => formatPx(Math.max(0, want[s] - border[s]))).join(" ")
    : fmt(want);
  issues.push({
    ...issueFor(match, "padding", severity, `Padding ${off.join("/")} is off: ${fmt(got)}${border ? " (with the border)" : ""} vs design ${fmt(want)}.`, {
      expected: fmt(want),
      actual: fmt(got),
      delta: worst,
    }),
    cssFix: `padding: ${cssPadding};`,
  });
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
  const issues: Issue[] = [];
  // Along a row the gap is column-gap, down a column row-gap; between the lines it is the other one
  const rowLike = match.design.layoutMode ? match.design.layoutMode !== "vertical" : !(direction ?? "row").startsWith("column");
  const delta = got - want;
  const severity = classify(delta, tolerances.spacing);
  if (severity) {
    issues.push({
      ...issueFor(match, "spacing", severity, `Gap between items is ${formatPx(got)}, design says ${formatPx(want)}.`, {
        expected: want,
        actual: got,
        delta,
      }),
      cssFix: `${rowLike ? "column-gap" : "row-gap"}: ${formatPx(want)};`,
    });
  }
  // A wrapping stack also has a gap between its lines (row-gap of a wrapping row)
  const wantCross = match.design.crossSpacing;
  const gotCross = match.element.crossGap;
  if (wantCross !== undefined && gotCross !== undefined) {
    const d = gotCross - wantCross;
    const s = classify(d, tolerances.spacing);
    if (s) {
      issues.push({
        ...issueFor(match, "spacing", s, `Gap between lines of items is ${formatPx(gotCross)}, design says ${formatPx(wantCross)}.`, {
          expected: wantCross,
          actual: gotCross,
          delta: d,
        }),
        cssFix: `${rowLike ? "row-gap" : "column-gap"}: ${formatPx(wantCross)};`,
      });
    }
  }
  return issues;
};

/** Drop shadow rule: one side has a shadow the other lacks, or the shadow sits, spreads or shades differently */
export const shadowRule: Rule = (match, { tolerances }) => {
  const { design, element } = match;
  if (design.type === "text") return [];
  const want = design.shadow;
  const got = element.shadow;
  if (!want && !got) return [];
  const fmt = (s: Shadow) => `${formatPx(s.x)} ${formatPx(s.y)} ${formatPx(s.blur)}`;
  // The whole shadow as CSS, from the design's effect: offset, blur, spread and colour with its opacity
  const css = (s: Shadow) =>
    `box-shadow: ${formatPx(s.x)} ${formatPx(s.y)} ${formatPx(s.blur)} ${formatPx(s.spread)} rgba(${s.color.r}, ${s.color.g}, ${s.color.b}, ${Math.round(s.color.a * 100) / 100});`;
  if (want && !got) return [{ ...issueFor(match, "shadow", "warning", "Drop shadow from the design is missing.", { expected: fmt(want), actual: "none" }), cssFix: css(want) }];
  if (got && !want) return [{ ...issueFor(match, "shadow", "warning", "Has a drop shadow the design does not have.", { expected: "none", actual: fmt(got) }), cssFix: "box-shadow: none;" }];
  const issues: Issue[] = [];
  const delta = Math.max(Math.abs(got!.x - want!.x), Math.abs(got!.y - want!.y), Math.abs(got!.blur - want!.blur), Math.abs(got!.spread - want!.spread));
  if (delta > 4) {
    const spread = got!.spread !== 0 || want!.spread !== 0;
    const show = (s: Shadow) => `${fmt(s)}${spread ? ` ${formatPx(s.spread)}` : ""}`;
    issues.push(
      {
        ...issueFor(match, "shadow", "info", `Drop shadow is ${show(got!)}, design says ${show(want!)} (x, y, blur${spread ? ", spread" : ""}).`, {
          expected: show(want!),
          actual: show(got!),
          delta,
        }),
        cssFix: css(want!),
      },
    );
  }
  // A shadow's strength is mostly its opacity: 10% black and 25% black read very differently
  const shade = colorDistance(flatten(want!.color), flatten(got!.color));
  if (shade > tolerances.color.error) {
    const name = (c: Shadow["color"]) => `${toHex({ ...c, a: 1 }).toUpperCase()} at ${Math.round(c.a * 100)}%`;
    issues.push(
      {
        ...issueFor(match, "shadow", "info", `Drop shadow colour is ${name(got!.color)}, design uses ${name(want!.color)}.`, {
          expected: name(want!.color),
          actual: name(got!.color),
          delta: shade,
        }),
        cssFix: css(want!),
      },
    );
  }
  return issues;
};
