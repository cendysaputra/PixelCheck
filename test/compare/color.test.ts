import { describe, expect, it } from "vitest";
import { DEFAULT_TOLERANCES } from "../../src/config/defaults.js";
import { backgroundRule, textColorRule } from "../../src/compare/rules/color.js";
import { backdrops } from "../../src/compare/engine.js";
import type { Match, RGBA } from "../../src/types.js";
import { designNode, element } from "../helpers/page.js";

const ctx = { tolerances: DEFAULT_TOLERANCES };
const rgb = (r: number, g: number, b: number, a = 1): RGBA => ({ r, g, b, a });

function textPair(want: RGBA, got: RGBA, opacity?: { design?: number; page?: number }): Match {
  return {
    design: designNode({ type: "text", text: "x", color: want, opacity: opacity?.design }),
    element: element({ text: "x", color: got, opacity: opacity?.page }),
    score: 1,
    method: "text",
  };
}

describe("textColorRule", () => {
  it("is silent for equal colors", () => {
    expect(textColorRule(textPair(rgb(75, 85, 99), rgb(75, 85, 99)), ctx)).toEqual([]);
  });

  it("flags a gray that drifted", () => {
    const [issue] = textColorRule(textPair(rgb(75, 85, 99), rgb(107, 114, 128)), ctx);
    expect(issue).toMatchObject({ kind: "color", severity: "error", expected: "#4B5563", actual: "#6B7280" });
    expect(issue?.message).toMatch(/Text color is #6B7280, design uses #4B5563 \(ΔE \d+\.\d\)\./);
  });

  it("accounts for layer opacity on both sides", () => {
    expect(textColorRule(textPair(rgb(0, 0, 0), rgb(0, 0, 0), { design: 0.5, page: 0.5 }), ctx)).toEqual([]);
    expect(textColorRule(textPair(rgb(0, 0, 0), rgb(0, 0, 0), { design: 0.5 }), ctx)).toHaveLength(1);
  });

  it("skips pairs without a color", () => {
    expect(textColorRule(textPair(rgb(0, 0, 0), undefined as never), ctx)).toEqual([]);
  });
});

describe("backgroundRule", () => {
  const boxPair = (want: RGBA | undefined, got: RGBA | undefined): Match => ({
    design: designNode({ type: "frame", background: want }),
    element: element({ background: got }),
    score: 1,
    method: "geometry",
  });

  it("flags a different fill", () => {
    expect(backgroundRule(boxPair(rgb(37, 99, 235), rgb(29, 78, 216)), ctx)[0]).toMatchObject({ kind: "background" });
  });

  it("flags a missing fill but not a nearly invisible one", () => {
    expect(backgroundRule(boxPair(rgb(255, 255, 255), undefined), ctx)[0]).toMatchObject({ actual: "transparent", severity: "warning" });
    expect(backgroundRule(boxPair(rgb(0, 0, 0, 0.02), undefined), ctx)).toEqual([]);
  });

  it("only notes a fill drawn by a gradient or an image, instead of calling it transparent", () => {
    const pair: Match = {
      design: designNode({ type: "frame", background: rgb(37, 99, 235) }),
      element: element({ backgroundImage: "gradient" }),
      score: 1,
      method: "geometry",
    };
    expect(backgroundRule(pair, ctx)).toEqual([
      expect.objectContaining({ severity: "info", actual: "gradient", message: "Background is a gradient, design fills it with #2563EB." }),
    ]);
  });

  it("is silent when the design has no fill or colors match", () => {
    expect(backgroundRule(boxPair(undefined, rgb(1, 2, 3)), ctx)).toEqual([]);
    expect(backgroundRule(boxPair(rgb(1, 2, 3), rgb(1, 2, 3)), ctx)).toEqual([]);
  });
});

describe("colours over what is behind them", () => {
  it("judges see-through text over the dark section it sits on, not over white", () => {
    const frame = designNode({ id: "1:1", depth: 0, parentId: null });
    const section = designNode({ id: "2:1", parentId: "1:1", background: rgb(0, 0, 0) });
    const title = designNode({ id: "3:1", type: "text", text: "Hi", parentId: "2:1", color: rgb(179, 179, 179) });
    const hero = element({ id: "e1", parentId: null, background: rgb(0, 0, 0) });
    const h1 = element({ id: "e2", parentId: "e1", text: "Hi", color: rgb(255, 255, 255, 0.7) });
    const backdrop = backdrops([frame, section, title], [hero, h1]);
    const match: Match = { design: title, element: h1, score: 1, method: "text" };
    // White at 70% over black looks like #B3B3B3: the same as the design
    expect(textColorRule(match, { ...ctx, backdrop })).toEqual([]);
    // Over white it would have looked far lighter
    expect(textColorRule(match, ctx)).toHaveLength(1);
  });

  it("lets a see-through design fill match a page that shows the same colour from behind", () => {
    const frame = designNode({ id: "1:1", depth: 0, parentId: null, background: rgb(37, 99, 235) });
    const card = designNode({ id: "2:1", parentId: "1:1", background: rgb(37, 99, 235, 0.5) });
    const page = element({ id: "e1", parentId: null, background: rgb(37, 99, 235) });
    const cardEl = element({ id: "e2", parentId: "e1" });
    const backdrop = backdrops([frame, card], [page, cardEl]);
    const match: Match = { design: card, element: cardEl, score: 1, method: "geometry" };
    expect(backgroundRule(match, { ...ctx, backdrop })).toEqual([]);
  });

  it("counts a rectangle placed under the text as behind it", () => {
    const frame = designNode({ id: "1:1", depth: 0, parentId: null, box: { x: 0, y: 0, width: 800, height: 600 } });
    // The card's dark fill is a rectangle painted before the title, not a fill on a frame around it
    const card = designNode({ id: "2:1", type: "shape", parentId: "1:1", box: { x: 0, y: 0, width: 400, height: 200 }, background: rgb(0, 0, 0) });
    const title = designNode({ id: "2:2", type: "text", text: "Hi", parentId: "1:1", box: { x: 20, y: 20, width: 100, height: 30 }, color: rgb(179, 179, 179) });
    // A rectangle painted after the title is in front of it, not behind
    const later = designNode({ id: "2:3", type: "shape", parentId: "1:1", box: { x: 0, y: 0, width: 400, height: 200 }, background: rgb(255, 0, 0) });
    const hero = element({ id: "e1", parentId: null, background: rgb(0, 0, 0) });
    const h1 = element({ id: "e2", parentId: "e1", text: "Hi", color: rgb(255, 255, 255, 0.7) });
    const backdrop = backdrops([frame, card, title, later], [hero, h1]);
    expect(backdrop({ design: title, element: h1, score: 1, method: "text" }, "design", false)).toEqual(rgb(0, 0, 0));
    expect(textColorRule({ design: title, element: h1, score: 1, method: "text" }, { ...ctx, backdrop })).toEqual([]);
  });
});

describe("gradient fills", () => {
  const pair = (e: Partial<Parameters<typeof element>[0]>): Match => ({
    design: designNode({ name: "Hero", gradient: true }),
    element: element(e),
    score: 1,
    method: "geometry",
  });

  it("wants a gradient on the page too", () => {
    expect(backgroundRule(pair({ backgroundImage: "gradient" }), ctx)).toEqual([]);
    expect(backgroundRule(pair({ background: rgb(37, 99, 235) }), ctx)[0]).toMatchObject({ severity: "warning", message: "Background is a flat #2563EB, design fills it with a gradient." });
    expect(backgroundRule(pair({}), ctx)[0]?.message).toBe("Background is transparent, design fills it with a gradient.");
  });
});
