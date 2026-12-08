import { describe, expect, it } from "vitest";
import { boxScore, colorSimilarity, proximity, sizeSimilarity, textScore } from "../../src/match/score.js";
import { designNode, element } from "../helpers/page.js";

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe("score helpers", () => {
  it("proximity decays with distance", () => {
    expect(proximity(box(0, 0, 10, 10), box(0, 0, 10, 10))).toBe(1);
    expect(proximity(box(0, 0, 10, 10), box(200, 0, 10, 10))).toBeCloseTo(Math.exp(-1));
  });

  it("sizeSimilarity compares width and height ratios", () => {
    expect(sizeSimilarity(box(0, 0, 100, 50), box(0, 0, 100, 50))).toBe(1);
    expect(sizeSimilarity(box(0, 0, 100, 50), box(0, 0, 50, 50))).toBe(0.75);
    expect(sizeSimilarity(box(0, 0, 0, 0), box(0, 0, 0, 0))).toBe(1);
  });

  it("colorSimilarity is neutral when a color is unknown", () => {
    expect(colorSimilarity(undefined, { r: 0, g: 0, b: 0, a: 1 })).toBe(0.5);
    expect(colorSimilarity({ r: 0, g: 0, b: 0, a: 1 }, { r: 0, g: 0, b: 0, a: 1 })).toBe(1);
    expect(colorSimilarity({ r: 0, g: 0, b: 0, a: 1 }, { r: 255, g: 255, b: 255, a: 1 })).toBe(0);
  });
});

describe("textScore", () => {
  it("scores matching text, honoring the design text transform", () => {
    const d = designNode({ type: "text", text: "Get started", textStyle: { textTransform: "uppercase" } as never });
    expect(textScore(d, element({ text: "GET STARTED" }))).toBeCloseTo(1);
    expect(textScore(d, element({ text: "Pricing" }))).toBe(0);
  });

  it("prefers the nearer element for equal text", () => {
    const d = designNode({ type: "text", text: "Read more", box: box(0, 0, 80, 20) });
    const near = textScore(d, element({ text: "Read more", box: box(0, 0, 80, 20) }));
    const far = textScore(d, element({ text: "Read more", box: box(0, 900, 80, 20) }));
    expect(near).toBeGreaterThan(far);
  });
});

describe("boxScore", () => {
  it("needs enough overlap", () => {
    const d = designNode({ box: box(0, 0, 100, 100) });
    expect(boxScore(d, element({ box: box(0, 0, 100, 100) }))).toBeGreaterThan(0.9);
    expect(boxScore(d, element({ box: box(90, 90, 100, 100) }))).toBe(0);
  });
});
