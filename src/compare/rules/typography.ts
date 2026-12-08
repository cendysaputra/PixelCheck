import { applyTextTransform } from "../../util/text.js";
import { formatPx, sameFontFamily } from "../../util/units.js";
import type { Issue } from "../../types.js";
import { classify } from "../severity.js";
import { issueFor, type Rule } from "./context.js";

/** Font family, size, weight, line height, letter spacing and text-transform of text layers. */
export const typographyRule: Rule = (match, { tolerances }) => {
  const want = match.design.textStyle;
  const got = match.element.textStyle;
  if (match.design.type !== "text" || !want || !got) return [];
  const issues: Issue[] = [];
  const box = match.element.textBox ?? match.element.box;

  if (want.fontFamily && !sameFontFamily(want.fontFamily, got.fontFamily)) {
    issues.push(
      issueFor(match, "font-family", "error", `Font is ${got.fontFamily}, design uses ${want.fontFamily}.`, {
        expected: want.fontFamily,
        actual: got.fontFamily,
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

  // "normal" line height on either side cannot be compared reliably; only compare two px values.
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

  const wantTransform = want.textTransform ?? "none";
  const gotTransform = got.textTransform ?? "none";
  // Text typed in capitals in the HTML looks the same as text-transform: uppercase, so compare what is rendered.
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
