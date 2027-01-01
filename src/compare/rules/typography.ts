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
  // Properties that change inside the Figma layer (one bold word) have no single value to compare
  const mixed = new Set(match.design.mixedStyle ?? []);

  if (!mixed.has("fontFamily") && want.fontFamily && !sameFontFamily(want.fontFamily, got.fontFamily)) {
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
  const sizeSeverity = mixed.has("fontSize") ? null : classify(sizeDelta, tolerances.fontSize);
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
  if (weightDelta !== 0 && !mixed.has("fontWeight")) {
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
  if (!mixed.has("lineHeight") && want.lineHeight !== null && got.lineHeight === null) {
    issues.push(
      issueFor(match, "line-height", "info", `Line height is the browser's "normal", design says ${formatPx(want.lineHeight)}.`, {
        expected: want.lineHeight,
        actual: "normal",
        box,
      }),
    );
  }
  if (!mixed.has("lineHeight") && want.lineHeight !== null && got.lineHeight !== null) {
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
  const lsSeverity = mixed.has("letterSpacing") ? null : classify(lsDelta, tolerances.letterSpacing);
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

  if (!mixed.has("italic") && (want.italic ?? false) !== (got.italic ?? false)) {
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
  if (!mixed.has("textDecoration") && wantDeco !== gotDeco) {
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
  if (!mixed.has("textTransform") && wantTransform !== gotTransform && !renderedSame) {
    issues.push(
      issueFor(match, "text-transform", "warning", `Text transform is ${gotTransform}, design says ${wantTransform}.`, {
        expected: wantTransform,
        actual: gotTransform,
        box,
      }),
    );
  }

  // Alignment only shows when the element is wider than its text, or the text wraps
  const wantAlign = want.textAlign ?? "left";
  const gotAlign = got.textAlign ?? "left";
  const textBox = match.element.textBox;
  const room = textBox ? match.element.box.width - textBox.width : 0;
  const wraps = textBox ? textBox.height > got.fontSize * 1.9 : false;
  if (wantAlign !== gotAlign && (room > 4 || wraps) && !(wantAlign === "justify" && gotAlign === "left" && !wraps)) {
    issues.push(
      issueFor(match, "text-align", "warning", `Text is aligned ${gotAlign}, design aligns it ${wantAlign}.`, { expected: wantAlign, actual: gotAlign, box }),
    );
  }

  // Small caps change how the letters look, like a transform does
  if (!mixed.has("textTransform") && (want.smallCaps ?? false) !== (got.smallCaps ?? false)) {
    issues.push(
      issueFor(match, "text-transform", "warning", want.smallCaps ? "Text is in normal capitals, design uses small caps." : "Text is in small caps, design uses normal capitals.", {
        expected: want.smallCaps ? "small-caps" : "normal",
        actual: got.smallCaps ? "small-caps" : "normal",
        box,
      }),
    );
  }

  return issues;
};
