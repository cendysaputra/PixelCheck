import { PNG } from "pngjs";

export function readPng(buffer: Buffer): PNG {
  return PNG.sync.read(buffer);
}

export function writePng(png: PNG): Buffer {
  return PNG.sync.write(png);
}

/** Crop or pad */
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

/** Onion skin blend */
export function blend(a: PNG, b: PNG, alpha = 0.5): PNG {
  if (a.width !== b.width || a.height !== b.height) throw new Error("blend needs images of the same size");
  const out = new PNG({ width: a.width, height: a.height });
  for (let i = 0; i < a.data.length; i += 4) {
    // Transparent pixels (a frame without a fill) are shown on white, as Figma and the page show them
    const aa = a.data[i + 3]! / 255;
    const ba = b.data[i + 3]! / 255;
    for (let c = 0; c < 3; c++) {
      const av = a.data[i + c]! * aa + 255 * (1 - aa);
      const bv = b.data[i + c]! * ba + 255 * (1 - ba);
      out.data[i + c] = Math.round(av * (1 - alpha) + bv * alpha);
    }
    out.data[i + 3] = 255;
  }
  return out;
}

/** Solid colour image */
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
