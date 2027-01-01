import { describe, expect, it } from "vitest";
import { DEFAULT_TOLERANCES } from "../../src/config/defaults.js";
import { typographyRule } from "../../src/compare/rules/typography.js";
import type { Match } from "../../src/types.js";
import { designNode, element, textStyle } from "../helpers/page.js";

const ctx = { tolerances: DEFAULT_TOLERANCES };

function pair(design: Parameters<typeof textStyle>[0], page: Parameters<typeof textStyle>[0], text = "Hello"): Match {
  return {
    design: designNode({ type: "text", name: "Title", text, textStyle: textStyle(design) }),
    element: element({ text, textStyle: textStyle(page) }),
    score: 1,
    method: "text",
  };
}

const kinds = (m: Match) => typographyRule(m, ctx).map((i) => `${i.kind}:${i.severity}`);

describe("typographyRule", () => {
  it("is silent when everything matches", () => {
    expect(kinds(pair({}, {}))).toEqual([]);
  });

  it("flags a different font family as an error, ignoring case and fallbacks", () => {
    expect(kinds(pair({ fontFamily: "Inter" }, { fontFamily: "Roboto" }))).toEqual(["font-family:error"]);
    expect(kinds(pair({ fontFamily: "Open Sans" }, { fontFamily: "open sans" }))).toEqual([]);
  });

  it("names a hashed next/font family by its real name", () => {
    const [issue] = typographyRule(pair({ fontFamily: "Inter" }, { fontFamily: "__Roboto_d65c78" }), ctx);
    expect(issue?.message).toBe("Font is Roboto, design uses Inter.");
    expect(issue?.actual).toBe("Roboto");
  });

  it("grades font size differences", () => {
    expect(kinds(pair({ fontSize: 16 }, { fontSize: 15 }))).toEqual(["font-size:warning"]);
    expect(kinds(pair({ fontSize: 16 }, { fontSize: 20 }))).toEqual(["font-size:error"]);
  });

  it("grades font weight differences", () => {
    expect(kinds(pair({ fontWeight: 600 }, { fontWeight: 700 }))).toEqual(["font-weight:warning"]);
    expect(kinds(pair({ fontWeight: 400 }, { fontWeight: 700 }))).toEqual(["font-weight:error"]);
  });

  it("compares line height only when both sides are px", () => {
    expect(kinds(pair({ lineHeight: 24 }, { lineHeight: 26 }))).toEqual(["line-height:warning"]);
    expect(kinds(pair({ lineHeight: 24 }, { lineHeight: 30 }))).toEqual(["line-height:error"]);
    expect(kinds(pair({ lineHeight: null }, { lineHeight: 30 }))).toEqual([]);
  });

  it("notes a page line height left at normal when the design sets one", () => {
    const [issue] = typographyRule(pair({ lineHeight: 24 }, { lineHeight: null }), ctx);
    expect(issue).toMatchObject({ kind: "line-height", severity: "info", expected: 24, actual: "normal" });
  });

  it("flags letter spacing", () => {
    const issues = typographyRule(pair({ letterSpacing: -1 }, { letterSpacing: 0 }), ctx);
    expect(issues[0]).toMatchObject({ kind: "letter-spacing", severity: "warning", expected: -1, actual: 0, delta: 1 });
  });

  it("flags text-transform only when the rendered text differs", () => {
    expect(kinds(pair({ textTransform: "uppercase" }, { textTransform: "none" }, "Shop"))).toEqual(["text-transform:warning"]);
    expect(kinds(pair({ textTransform: "uppercase" }, { textTransform: "none" }, "SHOP"))).toEqual([]);
  });

  it("ignores non-text layers", () => {
    const m = pair({ fontSize: 10 }, { fontSize: 30 });
    m.design.type = "frame";
    expect(typographyRule(m, ctx)).toEqual([]);
  });

  it("writes readable messages that point at both sides", () => {
    const [issue] = typographyRule(pair({ fontSize: 16 }, { fontSize: 15 }), ctx);
    expect(issue?.message).toBe("Font size is 15px, design says 16px.");
    expect(issue?.designNodeName).toBe("Title");
    expect(issue?.elementSelector).toMatch(/^div/);
  });

  it("flags italic text that the design sets upright, and the reverse", () => {
    expect(kinds(pair({ italic: false }, { italic: true }))).toEqual(["font-style:warning"]);
    expect(kinds(pair({ italic: true }, { italic: false }))).toEqual(["font-style:warning"]);
    expect(kinds(pair({ italic: true }, { italic: true }))).toEqual([]);
  });

  it("flags an underline the design does not have, and only notes a missing one", () => {
    expect(kinds(pair({ textDecoration: "none" }, { textDecoration: "underline" }))).toEqual(["text-decoration:warning"]);
    expect(kinds(pair({ textDecoration: "underline" }, { textDecoration: "none" }))).toEqual(["text-decoration:info"]);
    expect(kinds(pair({ textDecoration: "line-through" }, { textDecoration: "line-through" }))).toEqual([]);
  });

  it("skips properties that change inside the Figma text", () => {
    const m = pair({ fontWeight: 400, fontSize: 16 }, { fontWeight: 700, fontSize: 20 });
    expect(kinds(m)).toEqual(["font-size:error", "font-weight:error"]);
    expect(kinds({ ...m, design: { ...m.design, mixedStyle: ["fontWeight"] } })).toEqual(["font-size:error"]);
  });

  it("compares small caps", () => {
    expect(kinds(pair({ smallCaps: true }, { smallCaps: false }))).toEqual(["text-transform:warning"]);
    expect(kinds(pair({ smallCaps: true }, { smallCaps: true }))).toEqual([]);
    expect(kinds(pair({}, {}))).toEqual([]);
  });

  it("compares alignment when the element has room for it to show", () => {
    const wide = (d: object, p: object): Match => {
      const m = pair(d, p);
      return { ...m, element: { ...m.element, box: { x: 0, y: 0, width: 600, height: 24 }, textBox: { x: 250, y: 0, width: 100, height: 24 } } };
    };
    expect(kinds(wide({ textAlign: "center" }, { textAlign: "left" }))).toEqual(["text-align:warning"]);
    expect(kinds(wide({ textAlign: "center" }, { textAlign: "center" }))).toEqual([]);
    // The text fills its element, so where it is aligned cannot be seen
    const tight = pair({ textAlign: "center" }, { textAlign: "left" });
    expect(kinds({ ...tight, element: { ...tight.element, box: { x: 0, y: 0, width: 100, height: 24 }, textBox: { x: 0, y: 0, width: 100, height: 24 } } })).toEqual([]);
  });
});
