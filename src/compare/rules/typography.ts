import { applyTextTransform } from "../../util/text.js";
import { canonicalFontFamily, formatPx, sameFontFamily } from "../../util/units.js";
import type { Issue } from "../../types.js";
import { classify } from "../severity.js";
import { issueFor, pageBox, type Rule } from "./context.js";

/** Typography rule */
export const typographyRule: Rule = (match, { tolerances }) => {
  const want = match.design.textStyle;
  const got = match.element.textStyle;
  if (match.design.type !== "text" || !want || !got) return [];
  const issues: Issue[] = [];
  const box = pageBox(match);

  if (want.fontFamily && !sameFontFamily(want.fontFamily, got.fontFamily)) {
    const gotName = canonicalFontFamily(got.fontFamily);
    issues.push(
      issueFor(match, "font-family", "error", `Font is ${gotName}, design uses ${want.fontFamily}.`, {
        expected: want.fontFamily,
        actual: gotName,
        box,
      }),
    );
  }

  const sizeDelta = got.fontSize - want.fontSize;
  const sizeSeverity = classify(sizeDelta, tolerances.fontSize);
  if (sizeSeverity) {
    issues.push(
      issueFor(match, "font-size", sizeSeverity, `Font size is ${formatPx(got.fontSize)}, design says ${formatPx(want.fontSize)}.`, {
        expected: want.fontSize,
        actual: got.fontSize,
        delta: sizeDelta,
        box,
      }),
    );
  }

  const weightDelta = got.fontWeight - want.fontWeight;
  if (weightDelta !== 0) {
    issues.push(
      issueFor(
        match,
        "font-weight",
        Math.abs(weightDelta) >= 200 ? "error" : "warning",
        `Font weight is ${got.fontWeight}, design says ${want.fontWeight}.`,
        { expected: want.fontWeight, actual: got.fontWeight, delta: weightDelta, box },
      ),
    );
  }

  // "normal" depends on the font, so it cannot be graded; it is only noted when the design sets a height
  if (want.lineHeight !== null && got.lineHeight === null) {
    issues.push(
      issueFor(match, "line-height", "info", `Line height is the browser's "normal", design says ${formatPx(want.lineHeight)}.`, {
        expected: want.lineHeight,
        actual: "normal",
        box,
      }),
    );
  }
  if (want.lineHeight !== null && got.lineHeight !== null) {
    const lhDelta = got.lineHeight - want.lineHeight;
    const lhSeverity = classify(lhDelta, tolerances.lineHeight);
    if (lhSeverity) {
      issues.push(
        issueFor(match, "line-height", lhSeverity, `Line height is ${formatPx(got.lineHeight)}, design says ${formatPx(want.lineHeight)}.`, {
          expected: want.lineHeight,
          actual: got.lineHeight,
          delta: lhDelta,
          box,
        }),
      );
    }
  }

  const lsDelta = got.letterSpacing - want.letterSpacing;
  const lsSeverity = classify(lsDelta, tolerances.letterSpacing);
  if (lsSeverity) {
    issues.push(
      issueFor(
        match,
        "letter-spacing",
        lsSeverity,
        `Letter spacing is ${formatPx(got.letterSpacing)}, design says ${formatPx(want.letterSpacing)}.`,
        { expected: want.letterSpacing, actual: got.letterSpacing, delta: lsDelta, box },
      ),
    );
  }

  if ((want.italic ?? false) !== (got.italic ?? false)) {
    issues.push(
      issueFor(match, "font-style", "warning", got.italic ? "Text is italic, design is upright." : "Text is upright, design is italic.", {
        expected: want.italic ? "italic" : "normal",
        actual: got.italic ? "italic" : "normal",
        box,
      }),
    );
  }

  // A parent's underline is not in the child's computed style, so a missing one is only noted
  const wantDeco = want.textDecoration ?? "none";
  const gotDeco = got.textDecoration ?? "none";
  if (wantDeco !== gotDeco) {
    const extra = wantDeco === "none";
    issues.push(
      issueFor(
        match,
        "text-decoration",
        extra ? "warning" : "info",
        extra ? `Text has ${gotDeco === "underline" ? "an underline" : "a line through it"} the design does not have.` : `Design has ${wantDeco === "underline" ? "an underline" : "a line through the text"} the page may not show.`,
        { expected: wantDeco, actual: gotDeco, box },
      ),
    );
  }

  const wantTransform = want.textTransform ?? "none";
  const gotTransform = got.textTransform ?? "none";
  // Compare rendered case
  const renderedSame =
    applyTextTransform(match.element.text ?? "", gotTransform) === applyTextTransform(match.design.text ?? "", wantTransform);
  if (wantTransform !== gotTransform && !renderedSame) {
    issues.push(
      issueFor(match, "text-transform", "warning", `Text transform is ${gotTransform}, design says ${wantTransform}.`, {
        expected: wantTransform,
        actual: gotTransform,
        box,
      }),
    );
  }

  return issues;
};
