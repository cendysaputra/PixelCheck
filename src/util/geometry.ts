import type { Rect } from "../types.js";

export function area(r: Rect): number {
  return Math.max(0, r.width) * Math.max(0, r.height);
}

export function intersection(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= x || bottom <= y) return null;
  return { x, y, width: right - x, height: bottom - y };
}

/** Intersection over union, 0 (no overlap) to 1 (identical boxes). */
export function iou(a: Rect, b: Rect): number {
  const inter = intersection(a, b);
  if (!inter) return 0;
  const i = area(inter);
  const u = area(a) + area(b) - i;
  return u <= 0 ? 0 : i / u;
}

export function center(r: Rect): { x: number; y: number } {
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

/** Distance between the centers of two boxes. */
export function centerDistance(a: Rect, b: Rect): number {
  const ca = center(a);
  const cb = center(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

export function contains(outer: Rect, inner: Rect, tolerance = 0): boolean {
  return (
    inner.x >= outer.x - tolerance &&
    inner.y >= outer.y - tolerance &&
    inner.x + inner.width <= outer.x + outer.width + tolerance &&
    inner.y + inner.height <= outer.y + outer.height + tolerance
  );
}

export function translate(r: Rect, dx: number, dy: number): Rect {
  return { ...r, x: r.x + dx, y: r.y + dy };
}

export function scale(r: Rect, factor: number): Rect {
  return { x: r.x * factor, y: r.y * factor, width: r.width * factor, height: r.height * factor };
}

/** Smallest box that contains every given box. */
export function union(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let x = Infinity;
  let y = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const r of rects) {
    x = Math.min(x, r.x);
    y = Math.min(y, r.y);
    right = Math.max(right, r.x + r.width);
    bottom = Math.max(bottom, r.y + r.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Empty space between two boxes along an axis. Positive when they are apart,
 * negative when they overlap on that axis.
 */
export function gapBetween(a: Rect, b: Rect, axis: "x" | "y"): number {
  if (axis === "x") {
    return a.x <= b.x ? b.x - (a.x + a.width) : a.x - (b.x + b.width);
  }
  return a.y <= b.y ? b.y - (a.y + a.height) : a.y - (b.y + b.height);
}

export function roundRect(r: Rect, precision = 1): Rect {
  const f = Math.pow(10, precision);
  const round = (n: number) => Math.round(n * f) / f;
  return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) };
}
