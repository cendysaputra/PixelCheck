import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ReportFormat } from "../config/types.js";
import { slugify } from "./escape.js";
import { toCsv } from "./csv.js";
import { toCssFixes } from "./css-fixes.js";
import { toHtml } from "./html.js";
import { type ImageFiles, toJson } from "./json.js";
import { toJunit } from "./junit.js";
import { toMarkdown } from "./markdown.js";
import type { RunReport } from "./types.js";

export type { ReportFormat };

export const REPORT_FORMATS: readonly ReportFormat[] = ["html", "json", "markdown", "junit", "csv", "css"];

const FILE_NAMES: Record<ReportFormat, string> = {
  html: "report.html",
  json: "report.json",
  markdown: "report.md",
  junit: "junit.xml",
  csv: "issues.csv",
  css: "fixes.css",
};

/** How each report file starts, so a file is only removed when PixelCheck wrote it */
const SIGNATURES: Record<ReportFormat, RegExp> = {
  html: /<title>PixelCheck report/,
  json: /^\{\s*"reportVersion"/,
  markdown: /^# PixelCheck report/,
  junit: /<testsuites name="pixelcheck"/,
  csv: /^\uFEFF?check,severity,kind,/,
  css: /^\/\* PixelCheck: CSS with the design's values/,
};

function head(path: string): string {
  let fd: number | undefined;
  try {
    fd = openSync(path, "r");
    const buf = Buffer.alloc(512);
    return buf.toString("utf8", 0, readSync(fd, buf, 0, buf.length, 0));
  } catch {
    return "";
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/**
 * Remove reports an earlier run left in the folder in formats this run does not write, so a CI
 * artifact or test view never shows last week's junit.xml next to today's report. Files that do
 * not look like PixelCheck's own are left alone.
 */
function removeStaleReports(outDir: string, formats: readonly ReportFormat[]): void {
  for (const format of REPORT_FORMATS) {
    if (formats.includes(format)) continue;
    const path = join(outDir, FILE_NAMES[format]);
    if (SIGNATURES[format].test(head(path))) rmSync(path, { force: true });
  }
}

/**
 * Remove the screenshots an earlier run listed in its report.json. Without this, a renamed check or a run
 * without "json" leaves old image folders behind. Only paths of the form <folder>/<name>.png are touched.
 */
function removeStaleImages(outDir: string): void {
  const path = join(outDir, FILE_NAMES.json);
  if (!SIGNATURES.json.test(head(path))) return;
  let old: { checks?: Array<{ images?: Record<string, unknown> }> };
  try {
    old = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return;
  }
  const dirs = new Set<string>();
  for (const check of old.checks ?? []) {
    for (const rel of Object.values(check.images ?? {})) {
      if (typeof rel !== "string" || !/^[a-z0-9-]+\/[a-z-]+\.png$/.test(rel)) continue;
      rmSync(join(outDir, rel), { force: true });
      dirs.add(join(outDir, dirname(rel)));
    }
  }
  for (const dir of dirs) {
    try {
      if (readdirSync(dir).length === 0) rmdirSync(dir);
    } catch {
      // Already gone or not ours to remove
    }
  }
}

/** Write report files */
/** Screenshot bytes above which the HTML report links image files rather than carrying them inline */
export const INLINE_IMAGE_LIMIT = 40 * 1024 * 1024;

export function writeReports(run: RunReport, outDir: string, formats: readonly ReportFormat[], options: { inlineImageLimit?: number } = {}): string[] {
  mkdirSync(outDir, { recursive: true });
  removeStaleImages(outDir);
  removeStaleReports(outDir, formats);
  const written: string[] = [];
  const imageFiles: ImageFiles = {};
  const used = new Set<string>();

  // report.json points at image files. The HTML report carries its images inline, up to a size
  // (base64 makes them a third bigger); past it, the PNG files are written and the HTML links them.
  const inlineBytes = run.checks.reduce((sum, c) => sum + Object.values(c.images ?? {}).reduce((n, png) => n + (png?.length ?? 0), 0), 0);
  const linkImages = formats.includes("html") && inlineBytes > (options.inlineImageLimit ?? INLINE_IMAGE_LIMIT);
  const wantFiles = formats.includes("json") || linkImages;
  for (const check of run.checks) {
    if (!check.images || !wantFiles) continue;
    let dir = slugify(check.name);
    for (let n = 2; used.has(dir); n++) dir = `${slugify(check.name)}-${n}`;
    used.add(dir);
    mkdirSync(join(outDir, dir), { recursive: true });
    const files: ImageFiles[string] = {};
    for (const [key, png] of Object.entries(check.images) as Array<[keyof ImageFiles[string], Buffer | undefined]>) {
      if (!png) continue;
      const rel = `${dir}/${key}.png`;
      writeFileSync(join(outDir, rel), png);
      written.push(join(outDir, rel));
      files[key] = rel;
    }
    imageFiles[check.name] = files;
  }

  for (const format of formats) {
    const body =
      format === "html"
        ? toHtml(run, linkImages ? { imageFiles } : {})
        : format === "json"
          ? toJson(run, imageFiles)
          : format === "markdown"
            ? toMarkdown(run)
            : format === "csv"
              ? toCsv(run)
              : format === "css"
                ? toCssFixes(run)
                : toJunit(run);
    const path = join(outDir, FILE_NAMES[format]);
    writeFileSync(path, body);
    written.push(path);
  }
  return written;
}
