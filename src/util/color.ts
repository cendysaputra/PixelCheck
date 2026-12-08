import type { RGBA } from "../types.js";

const NAMED: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  gray: "#808080",
  grey: "#808080",
  silver: "#c0c0c0",
  yellow: "#ffff00",
  orange: "#ffa500",
  purple: "#800080",
  navy: "#000080",
  teal: "#008080",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseHex(input: string): RGBA | null {
  const hex = input.replace(/^#/, "");
  if (!/^[0-9a-f]+$/i.test(hex)) return null;
  const expand = (s: string) => (s.length === 1 ? s + s : s);
  let parts: string[];
  if (hex.length === 3 || hex.length === 4) {
    parts = hex.split("").map(expand);
  } else if (hex.length === 6 || hex.length === 8) {
    parts = hex.match(/../g) ?? [];
  } else {
    return null;
  }
  const [r, g, b, a] = parts.map((p) => parseInt(p, 16));
  return {
    r: r ?? 0,
    g: g ?? 0,
    b: b ?? 0,
    a: a === undefined ? 1 : Math.round((a / 255) * 1000) / 1000,
  };
}

function parseChannel(token: string, max: number): number {
  if (token.endsWith("%")) return (parseFloat(token) / 100) * max;
  return parseFloat(token);
}

function parseAlpha(token: string | undefined): number {
  if (token === undefined) return 1;
  if (token.endsWith("%")) return clamp(parseFloat(token) / 100, 0, 1);
  return clamp(parseFloat(token), 0, 1);
}

function splitArgs(body: string): string[] {
  // Supports both "r, g, b, a" and "r g b / a".
  return body
    .replace(/\//g, " ")
    .split(/[\s,]+/)
    .filter(Boolean);
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

/** Parse a CSS color string (hex, rgb(a), hsl(a), a few names). Returns null when unknown. */
export function parseColor(input: string): RGBA | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  if (value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (value.startsWith("#")) return parseHex(value);
  const named = NAMED[value];
  if (named) return parseHex(named);

  const fn = /^(rgba?|hsla?)\((.*)\)$/.exec(value);
  if (!fn) return null;
  const [, name, body = ""] = fn;
  const args = splitArgs(body);
  if (args.length < 3) return null;
  const [a0 = "0", a1 = "0", a2 = "0", a3] = args;

  if (name === "rgb" || name === "rgba") {
    return {
      r: Math.round(clamp(parseChannel(a0, 255), 0, 255)),
      g: Math.round(clamp(parseChannel(a1, 255), 0, 255)),
      b: Math.round(clamp(parseChannel(a2, 255), 0, 255)),
      a: parseAlpha(a3),
    };
  }
  const [r, g, b] = hslToRgb(parseFloat(a0), parseChannel(a1, 1), parseChannel(a2, 1));
  return { r: Math.round(r), g: Math.round(g), b: Math.round(b), a: parseAlpha(a3) };
}

/** Format a color as #rrggbb, or #rrggbbaa when it is not fully opaque. */
export function toHex(color: RGBA): string {
  const h = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");
  const base = `#${h(color.r)}${h(color.g)}${h(color.b)}`;
  return color.a >= 1 ? base : base + h(color.a * 255);
}

/** Alpha-composite a color over a background (white by default). */
export function flatten(color: RGBA, background: RGBA = { r: 255, g: 255, b: 255, a: 1 }): RGBA {
  const a = clamp(color.a, 0, 1);
  return {
    r: color.r * a + background.r * (1 - a),
    g: color.g * a + background.g * (1 - a),
    b: color.b * a + background.b * (1 - a),
    a: 1,
  };
}

/** Convert a Figma color (channels in 0-1) to RGBA. */
export function fromFigmaColor(color: { r: number; g: number; b: number; a?: number }, opacity = 1): RGBA {
  return {
    r: Math.round(color.r * 255),
    g: Math.round(color.g * 255),
    b: Math.round(color.b * 255),
    a: Math.round((color.a ?? 1) * opacity * 1000) / 1000,
  };
}

export function isTransparent(color: RGBA | undefined): boolean {
  return !color || color.a <= 0.001;
}
