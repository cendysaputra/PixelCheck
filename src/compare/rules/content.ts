import type { DesignNode, Issue } from "../../types.js";
import { applyTextTransform, normalizeText, normalizeTextKeepCase, textSimilarity, truncate } from "../../util/text.js";
import { issueFor, pageBox, type Rule } from "./context.js";

/** Text content rule */
export const textContentRule: Rule = (match) => {
  const { design, element } = match;
  if (design.type !== "text" || design.text === undefined || element.text === undefined || design.dynamicText) return [];
  // Compare the text as it shows on screen, with each side's own text-transform applied
  const designTransform = design.textStyle?.textTransform ?? "none";
  const pageTransform = element.textStyle?.textTransform ?? "none";
  const want = applyTextTransform(design.text, designTransform);
  const got = applyTextTransform(element.text, pageTransform);
  if (normalizeTextKeepCase(want) === normalizeTextKeepCase(got)) return [];
  if (normalizeText(want) === normalizeText(got)) {
    // Only letter case differs: when the transforms differ, the text-transform rule reports it already
    if (designTransform !== pageTransform) return [];
    return [
      issueFor(match, "text-content", "warning", `Letter case differs from the design: "${truncate(got, 60)}" vs "${truncate(want, 60)}".`, {
        expected: design.text,
        actual: element.text,
        delta: 0,
        box: pageBox(match),
      }),
    ];
  }
  const similarity = textSimilarity(want, element.text);
  return [
    issueFor(match, "text-content", "warning", `Text differs from the design: "${truncate(element.text, 60)}" vs "${truncate(design.text, 60)}".`, {
      expected: design.text,
      actual: element.text,
      delta: Math.round((1 - similarity) * 100),
      box: pageBox(match),
    }),
  ];
};

/** Clipped text rule: the page cuts off text that the design shows whole */
export const clippedTextRule: Rule = (match) => {
  const { design, element } = match;
  if (design.type !== "text" || !element.clipped || design.truncated) return [];
  return [
    issueFor(match, "text-content", "warning", `Text is cut off on the page: "${truncate(element.text ?? "", 60)}" does not fit its box, while the design shows it whole.`, {
      expected: design.text,
      actual: "cut off",
      box: pageBox(match),
    }),
  ];
};

/** Missing layer issues */
export function missingIssues(unmatched: DesignNode[]): Issue[] {
  return unmatched.map((node) => ({
    kind: "missing" as const,
    severity: node.type === "text" ? ("error" as const) : ("warning" as const),
    message:
      node.type === "text"
        ? `Text "${truncate(node.text ?? "", 60)}" from layer "${node.name}" was not found on the page.`
        : `Layer "${node.name}" has no matching element on the page.`,
    designNodeId: node.id,
    designNodeName: node.name,
    expected: node.type === "text" ? node.text : node.name,
    box: node.box,
  }));
}

/**
 * Stretched image rule: an <img> whose box has another shape than its picture, drawn with the default
 * object-fit: fill, is squashed or stretched on the page, whatever the design shows.
 */
export const stretchedImageRule: Rule = (match) => {
  const from = match.element.stretchedFrom;
  const box = match.element.box;
  if (!from || box.width < 8 || box.height < 8) return [];
  const shown = box.width / box.height;
  const picture = from.width / from.height;
  const off = Math.abs(shown / picture - 1);
  // Rounding of a scaled picture moves the ratio a little; 3% and up is visible
  if (off < 0.03) return [];
  const way = shown > picture ? "stretched wide" : "squashed narrow";
  return [
    issueFor(
      match,
      "image",
      off >= 0.1 ? "warning" : "info",
      `Image is ${way}: shown at ${Math.round(box.width)}×${Math.round(box.height)} but the picture is ${from.width}×${from.height}. Use object-fit: cover or contain, or a picture of the right shape.`,
      { expected: `${from.width}×${from.height}`, actual: `${Math.round(box.width)}×${Math.round(box.height)}`, delta: Math.round(off * 100) },
    ),
  ];
};

/**
 * Blurry image rule: an <img> shown much larger than its picture file looks soft. Measured at the
 * capture's 1× pixel ratio, so a picture made for 2× screens is never reported.
 */
export const blurryImageRule: Rule = (match) => {
  const pic = match.element.picture;
  const box = match.element.box;
  if (!pic || box.width < 32 || box.height < 32) return [];
  const sx = box.width / pic.width;
  const sy = box.height / pic.height;
  // How much the picture is enlarged: cover fills the box (the larger scale), contain fits inside it
  const scale = pic.fit === "contain" || pic.fit === "scale-down" ? Math.min(sx, sy) : pic.fit === "none" ? 1 : Math.max(sx, sy);
  if (scale < 1.5) return [];
  return [
    issueFor(
      match,
      "image",
      "info",
      `Image looks blurry: its ${pic.width}×${pic.height} picture is shown ${scale.toFixed(1)}× larger (${Math.round(box.width)}×${Math.round(box.height)}). Serve a larger picture, or one per screen size with srcset.`,
      { expected: `at least ${Math.round(box.width)}×${Math.round(box.height)}`, actual: `${pic.width}×${pic.height}`, delta: Math.round(scale * 10) / 10 },
    ),
  ];
};

/** Image rule: the page element paired with a design image is an <img> that failed to load */
export const brokenImageRule: Rule = (match) => {
  if (!match.element.brokenImage) return [];
  return [issueFor(match, "image", "error", "Image did not load on the page (broken link or blocked file).", { expected: match.design.name, actual: "broken image" })];
};
