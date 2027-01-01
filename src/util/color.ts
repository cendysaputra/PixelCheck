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
  // Comma or slash syntax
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

type Vec3 = [number, number, number];

function mul(m: readonly number[], v: Vec3): Vec3 {
  return [
    (m[0] as number) * v[0] + (m[1] as number) * v[1] + (m[2] as number) * v[2],
    (m[3] as number) * v[0] + (m[4] as number) * v[1] + (m[5] as number) * v[2],
    (m[6] as number) * v[0] + (m[7] as number) * v[1] + (m[8] as number) * v[2],
  ];
}

// CSS Color 4 conversion matrices
const XYZ_D50_TO_LINEAR_SRGB = [
  3.1341359569958707, -1.6173863321612538, -0.4906619460083532, -0.978795502912089, 1.916254567259524,
  0.03344273116131949, 0.07195537988411677, -0.2289768264158322, 1.405386058324125,
];
const LINEAR_P3_TO_LINEAR_SRGB = [
  1.2249401762805598, -0.22494017628055996, 0, -0.04205695470968816, 1.0420569547096882, 0, -0.019637554590334432,
  -0.07863604555063189, 1.0982736001409663,
];

const XYZ_D65_TO_LINEAR_SRGB = [
  3.2409699419045226, -1.537383177570094, -0.4986107602930034, -0.9692436362808796, 1.8759675015077202,
  0.04155505740717559, 0.05563007969699366, -0.20397695888897652, 1.0569715142428786,
];
const LINEAR_A98_TO_XYZ_D65 = [
  0.5766690429101305, 0.1855582379065463, 0.1882286462349947, 0.29734497525053605, 0.6273635662554661,
  0.07529145849399788, 0.02703136138641234, 0.07068885253582723, 0.9913375368376388,
];
const LINEAR_PROPHOTO_TO_XYZ_D50 = [
  0.7977666449006423, 0.13518129740053308, 0.0313477341283922, 0.2880748288194013, 0.711835234241873,
  0.00008993693872564, 0, 0, 0.8251046025104602,
];
const LINEAR_REC2020_TO_XYZ_D65 = [
  0.6369580483012914, 0.14461690358620832, 0.1688809751641721, 0.2627002120112671, 0.6779980715188708,
  0.05930171646986196, 0, 0.028072693049087428, 1.060985057710791,
];

/** Applies a transfer function to the size of each channel, keeping its sign (CSS Color 4 extends them this way) */
function signed(v: Vec3, f: (abs: number) => number): Vec3 {
  return v.map((c) => (c < 0 ? -f(-c) : f(c))) as Vec3;
}

function a98Decode(abs: number): number {
  return abs ** (563 / 256);
}

function prophotoDecode(abs: number): number {
  return abs <= 16 / 512 ? abs / 16 : abs ** 1.8;
}

function rec2020Decode(abs: number): number {
  const alpha = 1.09929682680944;
  const beta = 0.018053968510807;
  return abs < beta * 4.5 ? abs / 4.5 : ((abs + alpha - 1) / alpha) ** (1 / 0.45);
}

function gammaEncode(c: number): number {
  const sign = c < 0 ? -1 : 1;
  const abs = Math.abs(c);
  return sign * (abs <= 0.0031308 ? abs * 12.92 : 1.055 * abs ** (1 / 2.4) - 0.055);
}

function gammaDecode(c: number): number {
  const sign = c < 0 ? -1 : 1;
  const abs = Math.abs(c);
  return sign * (abs <= 0.04045 ? abs / 12.92 : ((abs + 0.055) / 1.055) ** 2.4);
}

function oklabToLinearSrgb(l: number, a: number, b: number): Vec3 {
  const l_ = (l + 0.3963377773761749 * a + 0.2158037573099136 * b) ** 3;
  const m_ = (l - 0.1055613458156586 * a - 0.0638541728258133 * b) ** 3;
  const s_ = (l - 0.0894841775298119 * a - 1.2914855480194092 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

function labToLinearSrgb(l: number, a: number, b: number): Vec3 {
  const kappa = 24389 / 27;
  const epsilon = 216 / 24389;
  const fy = (l + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const x = fx ** 3 > epsilon ? fx ** 3 : (116 * fx - 16) / kappa;
  const y = l > kappa * epsilon ? fy ** 3 : l / kappa;
  const z = fz ** 3 > epsilon ? fz ** 3 : (116 * fz - 16) / kappa;
  return mul(XYZ_D50_TO_LINEAR_SRGB, [x * 0.3457 / 0.3585, y, z * (1 - 0.3457 - 0.3585) / 0.3585]);
}

function fromLinear(rgb: Vec3, alpha: number): RGBA {
  const to255 = (c: number) => Math.round(clamp(gammaEncode(c), 0, 1) * 255);
  return { r: to255(rgb[0]), g: to255(rgb[1]), b: to255(rgb[2]), a: alpha };
}

/** Number or percentage, "none" is 0 */
function component(token: string, percentScale: number): number {
  if (token === "none") return 0;
  if (token.endsWith("%")) return (parseFloat(token) / 100) * percentScale;
  return parseFloat(token);
}

function hue(token: string): number {
  if (token === "none") return 0;
  const value = parseFloat(token);
  if (token.endsWith("turn")) return value * 360;
  if (token.endsWith("grad")) return value * 0.9;
  if (token.endsWith("rad")) return (value * 180) / Math.PI;
  return value;
}

function parseModern(name: string, args: string[]): RGBA | null {
  const [a0 = "0", a1 = "0", a2 = "0", a3] = args;
  const alpha = a3 === "none" ? 0 : parseAlpha(a3);
  if (name === "oklab") return fromLinear(oklabToLinearSrgb(component(a0, 1), component(a1, 0.4), component(a2, 0.4)), alpha);
  if (name === "oklch") {
    const c = component(a1, 0.4);
    const h = (hue(a2) * Math.PI) / 180;
    return fromLinear(oklabToLinearSrgb(component(a0, 1), c * Math.cos(h), c * Math.sin(h)), alpha);
  }
  if (name === "lab") return fromLinear(labToLinearSrgb(component(a0, 100), component(a1, 125), component(a2, 125)), alpha);
  if (name === "lch") {
    const c = component(a1, 150);
    const h = (hue(a2) * Math.PI) / 180;
    return fromLinear(labToLinearSrgb(component(a0, 100), c * Math.cos(h), c * Math.sin(h)), alpha);
  }
  return null;
}

function parseColorFunction(args: string[]): RGBA | null {
  const [space, a0 = "0", a1 = "0", a2 = "0", a3] = args;
  const alpha = a3 === "none" ? 0 : parseAlpha(a3);
  const v: Vec3 = [component(a0, 1), component(a1, 1), component(a2, 1)];
  if (space === "srgb") return fromLinear([gammaDecode(v[0]), gammaDecode(v[1]), gammaDecode(v[2])], alpha);
  if (space === "srgb-linear") return fromLinear(v, alpha);
  if (space === "display-p3") {
    return fromLinear(mul(LINEAR_P3_TO_LINEAR_SRGB, [gammaDecode(v[0]), gammaDecode(v[1]), gammaDecode(v[2])]), alpha);
  }
  if (space === "a98-rgb") return fromLinear(mul(XYZ_D65_TO_LINEAR_SRGB, mul(LINEAR_A98_TO_XYZ_D65, signed(v, a98Decode))), alpha);
  if (space === "prophoto-rgb") return fromLinear(mul(XYZ_D50_TO_LINEAR_SRGB, mul(LINEAR_PROPHOTO_TO_XYZ_D50, signed(v, prophotoDecode))), alpha);
  if (space === "rec2020") return fromLinear(mul(XYZ_D65_TO_LINEAR_SRGB, mul(LINEAR_REC2020_TO_XYZ_D65, signed(v, rec2020Decode))), alpha);
  if (space === "xyz" || space === "xyz-d65") return fromLinear(mul(XYZ_D65_TO_LINEAR_SRGB, v), alpha);
  if (space === "xyz-d50") return fromLinear(mul(XYZ_D50_TO_LINEAR_SRGB, v), alpha);
  return null;
}

/** Parse CSS colour */
export function parseColor(input: string): RGBA | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  if (value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (value.startsWith("#")) return parseHex(value);
  const named = NAMED[value];
  if (named) return parseHex(named);

  const fn = /^(rgba?|hsla?|oklab|oklch|lab|lch|color)\((.*)\)$/.exec(value);
  if (!fn) return null;
  const [, name = "", body = ""] = fn;
  const args = splitArgs(body);
  if (name === "color") {
    if (args.length < 4) return null;
    return validColor(parseColorFunction(args));
  }
  if (args.length < 3) return null;
  if (name !== "rgb" && name !== "rgba" && name !== "hsl" && name !== "hsla") return validColor(parseModern(name, args));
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

function validColor(color: RGBA | null): RGBA | null {
  if (!color) return null;
  return [color.r, color.g, color.b, color.a].every(Number.isFinite) ? color : null;
}

/** Format hex colour */
export function toHex(color: RGBA): string {
  const h = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");
  const base = `#${h(color.r)}${h(color.g)}${h(color.b)}`;
  return color.a >= 1 ? base : base + h(color.a * 255);
}

/** Flatten over background */
export function flatten(color: RGBA, background: RGBA = { r: 255, g: 255, b: 255, a: 1 }): RGBA {
  const a = clamp(color.a, 0, 1);
  return {
    r: color.r * a + background.r * (1 - a),
    g: color.g * a + background.g * (1 - a),
    b: color.b * a + background.b * (1 - a),
    a: 1,
  };
}

/** Convert Figma colour */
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
