import { describe, expect, it } from "vitest";
import { levenshtein, levenshteinWithin, normalizedSimilarity, textSimilarity } from "../../src/util/text.js";

const words = ["sign", "up", "pricing", "get", "started", "free", "plan", "team", "lorem", "ipsum", "é", "ß"];
function sample(seed: number): string {
  let x = seed * 2654435761;
  const out: string[] = [];
  const n = (seed % 7) + 1;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    out.push(words[x % words.length] as string);
  }
  return out.join(" ");
}

function reference(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) (d[0] as number[])[j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const row = d[i] as number[];
      const up = d[i - 1] as number[];
      row[j] = Math.min((up[j] as number) + 1, (row[j - 1] as number) + 1, (up[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return (d[a.length] as number[])[b.length] as number;
}

function randomString(len: number, seed: number, alphabet: string): string {
  let x = seed >>> 0 || 1;
  let out = "";
  for (let i = 0; i < len; i++) {
    x = (x * 1664525 + 1013904223) >>> 0;
    out += alphabet[x % alphabet.length];
  }
  return out;
}

describe("levenshtein", () => {
  it("matches the plain dynamic program, including lengths around 32 and 64", () => {
    const lengths = [0, 1, 2, 5, 31, 32, 33, 40, 63, 64, 65, 97, 130];
    let seed = 1;
    for (const la of lengths) {
      for (const lb of lengths) {
        for (const alphabet of ["ab", "abcdefgh ", "héß😀x"]) {
          const a = randomString(la, seed++, alphabet);
          const b = randomString(lb, seed++, alphabet);
          expect(levenshtein(a, b)).toBe(reference(a, b));
        }
      }
    }
  });
});

describe("levenshteinWithin", () => {
  it("matches full levenshtein within the bound", () => {
    for (let i = 0; i < 300; i++) {
      const a = sample(i);
      const b = sample(i * 31 + 7);
      const full = levenshtein(a, b);
      for (const max of [0, 1, 3, 8, 40]) {
        const bounded = levenshteinWithin(a, b, max);
        if (full <= max) expect(bounded).toBe(full);
        else expect(bounded).toBe(max + 1);
      }
    }
  });

  it("handles empty strings and identical input", () => {
    expect(levenshteinWithin("", "abc", 5)).toBe(3);
    expect(levenshteinWithin("abc", "", 1)).toBe(2);
    expect(levenshteinWithin("same", "same", 0)).toBe(0);
  });
});

describe("normalizedSimilarity", () => {
  it("agrees with textSimilarity above the threshold", () => {
    for (let i = 0; i < 200; i++) {
      const a = sample(i);
      const b = sample(i + 1);
      const full = textSimilarity(a, b);
      const fast = normalizedSimilarity(a, b, 0.6);
      if (full >= 0.6) expect(fast).toBeCloseTo(full, 10);
      else expect(fast).toBe(0);
    }
  });
});
