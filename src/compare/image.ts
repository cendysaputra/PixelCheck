import { PNG } from "pngjs";

export function readPng(buffer: Buffer): PNG {
  return PNG.sync.read(buffer);
}

export function writePng(png: PNG): Buffer {
  return PNG.sync.write(png);
}

/** Copy the top-left `width` x `height` area of an image, padding with white when the source is smaller. */
export function cropTo(src: PNG, width: number, height: number): PNG {
  const out = new PNG({ width, height });
  out.data.fill(255);
  const w = Math.min(width, src.width);
  const h = Math.min(height, src.height);
  for (let y = 0; y < h; y++) {
    const from = y * src.width * 4;
    src.data.copy(out.data, y * width * 4, from, from + w * 4);
  }
  return out;
}

/** Mix two same-size images, `alpha` of the second over the first (onion skin view). */
export function blend(a: PNG, b: PNG, alpha = 0.5): PNG {
  if (a.width !== b.width || a.height !== b.height) throw new Error("blend needs images of the same size");
  const out = new PNG({ width: a.width, height: a.height });
  for (let i = 0; i < a.data.length; i += 4) {
    for (let c = 0; c < 3; c++) out.data[i + c] = Math.round(a.data[i + c]! * (1 - alpha) + b.data[i + c]! * alpha);
    out.data[i + 3] = 255;
  }
  return out;
}

/** Make a solid image, handy for tests and placeholders. */
export function solidPng(width: number, height: number, rgb: [number, number, number]): PNG {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = rgb[0];
    png.data[i + 1] = rgb[1];
    png.data[i + 2] = rgb[2];
    png.data[i + 3] = 255;
  }
  return png;
}
