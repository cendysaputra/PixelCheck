/** Normalize for matching: also ignores letter case */
export function normalizeText(input: string): string {
  return normalizeTextKeepCase(input).toLowerCase();
}

/** Same as normalizeText, but keeps letter case, for comparing copy that is already paired */
export function normalizeTextKeepCase(input: string): string {
  return input
    // Soft hyphens, zero-width spaces and joiners, word joiner, BOM: invisible on screen
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, "")
    // Acute accent typed as an apostrophe ("don´t"); NFKC would turn it into a space and a combining mark
    .replace(/\u00B4/g, "'")
    .normalize("NFKC")
    // Double prime (NFKC writes it as two primes) reads as a double quote, as in 5″
    .replace(/\u2032\u2032/g, '"')
    // Curly quotes, the modifier letter apostrophe (ʼ) and the prime (′)
    .replace(/[‘’‚‛\u02BC\u2032]/g, "'")
    .replace(/[“”„‟]/g, '"')
    // Hyphen, non-breaking hyphen, figure dash, en and em dash, horizontal bar, minus sign
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Bit-parallel Levenshtein (Myers / Hyyrö), UTF-16 code units
const peq = new Uint32Array(0x10000);

function myers32(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  const last = 1 << (n - 1);
  let pv = -1;
  let mv = 0;
  let score = n;
  for (let i = 0; i < n; i++) peq[a.charCodeAt(i)] = (peq[a.charCodeAt(i)] as number) | (1 << i);
  for (let j = 0; j < m; j++) {
    let eq = peq[b.charCodeAt(j)] as number;
    const xv = eq | mv;
    eq |= ((eq & pv) + pv) ^ pv;
    mv |= ~(eq | pv);
    pv &= eq;
    if (mv & last) score++;
    if (pv & last) score--;
    mv = (mv << 1) | 1;
    pv = (pv << 1) | ~(xv | mv);
    mv &= xv;
  }
  for (let i = 0; i < n; i++) peq[a.charCodeAt(i)] = 0;
  return score;
}

function myersBlocks(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  const hsize = Math.ceil(n / 32);
  const vsize = Math.ceil(m / 32);
  const phc = new Int32Array(hsize).fill(-1);
  const mhc = new Int32Array(hsize);
  let score = m;
  for (let block = 0; block < vsize; block++) {
    const start = block * 32;
    const end = Math.min(start + 32, m);
    const lastBlock = block === vsize - 1;
    for (let k = start; k < end; k++) peq[b.charCodeAt(k)] = (peq[b.charCodeAt(k)] as number) | (1 << k);
    let mv = 0;
    let pv = -1;
    for (let i = 0; i < n; i++) {
      const eq = peq[a.charCodeAt(i)] as number;
      const word = i >>> 5;
      const pb = ((phc[word] as number) >>> i) & 1;
      const mb = ((mhc[word] as number) >>> i) & 1;
      const xv = eq | mv;
      const xh = ((((eq | mb) & pv) + pv) ^ pv) | eq | mb;
      let ph = mv | ~(xh | pv);
      let mh = pv & xh;
      if (lastBlock) {
        score += (ph >>> (m - 1)) & 1;
        score -= (mh >>> (m - 1)) & 1;
      }
      if ((ph >>> 31) ^ pb) phc[word] = (phc[word] as number) ^ (1 << i);
      if ((mh >>> 31) ^ mb) mhc[word] = (mhc[word] as number) ^ (1 << i);
      ph = (ph << 1) | pb;
      mh = (mh << 1) | mb;
      pv = mh | ~(xv | ph);
      mv = ph & xv;
    }
    for (let k = start; k < end; k++) peq[b.charCodeAt(k)] = 0;
  }
  return score;
}

/** Levenshtein distance */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length < b.length) [a, b] = [b, a];
  if (b.length === 0) return a.length;
  if (a.length <= 32) return myers32(a, b);
  return myersBlocks(a, b);
}

/** Bounded Levenshtein: max + 1 when over max */
export function levenshteinWithin(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = levenshtein(a, b);
  return d > max ? max + 1 : d;
}

/** Similarity of normalized text, 0 below min */
export function normalizedSimilarity(na: string, nb: string, min = 0): number {
  if (na === nb) return 1;
  const longest = Math.max(na.length, nb.length);
  const max = Math.floor((1 - min) * longest + 1e-9);
  const d = levenshteinWithin(na, nb, max);
  if (d > max) return 0;
  const sim = 1 - d / longest;
  return sim < min ? 0 : sim;
}

/** Normalized text similarity */
export function textSimilarity(a: string, b: string): number {
  return normalizedSimilarity(normalizeText(a), normalizeText(b));
}

/** Apply text transform */
export function applyTextTransform(text: string, transform: string | undefined): string {
  switch (transform) {
    case "uppercase":
      return text.toUpperCase();
    case "lowercase":
      return text.toLowerCase();
    case "capitalize":
      // Capitalize word starts
      return text.replace(/(?<![\p{L}\p{N}\p{M}'’])\p{L}/gu, (c) => c.toUpperCase());
    default:
      return text;
  }
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Truncate for display, counting what a reader sees as one character (an emoji, a flag, a letter with its
 * accent), so a cut never splits one in half and leaves a broken character in the report
 */
export function truncate(text: string, max = 40): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const parts = Array.from(graphemes.segment(clean), (s) => s.segment);
  return parts.length <= max ? clean : parts.slice(0, max - 1).join("") + "…";
}

/** Closest known word for a typo, case-insensitive, or undefined when nothing is close (at most 2 edits, or 3 for long words) */
export function closestMatch(word: string, known: readonly string[]): string | undefined {
  const w = word.toLowerCase();
  let best: string | undefined;
  let bestDistance = Infinity;
  for (const k of known) {
    const d = levenshtein(w, k.toLowerCase());
    if (d < bestDistance) {
      best = k;
      bestDistance = d;
    }
  }
  const allowed = w.length > 8 ? 3 : 2;
  return bestDistance <= allowed ? best : undefined;
}
