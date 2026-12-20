import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ReportFormat } from "../config/types.js";
import { slugify } from "./escape.js";
import { toCsv } from "./csv.js";
import { toHtml } from "./html.js";
import { type ImageFiles, toJson } from "./json.js";
import { toJunit } from "./junit.js";
import { toMarkdown } from "./markdown.js";
import type { RunReport } from "./types.js";

export type { ReportFormat };

export const REPORT_FORMATS: readonly ReportFormat[] = ["html", "json", "markdown", "junit", "csv"];

const FILE_NAMES: Record<ReportFormat, string> = {
  html: "report.html",
  json: "report.json",
  markdown: "report.md",
  junit: "junit.xml",
  csv: "issues.csv",
};

/** Write report files */
export function writeReports(run: RunReport, outDir: string, formats: readonly ReportFormat[]): string[] {
  mkdirSync(outDir, { recursive: true });
  const written: string[] = [];
  const imageFiles: ImageFiles = {};
  const used = new Set<string>();

  // Only report.json points at image files; the HTML report carries its images inline
  const wantFiles = formats.includes("json");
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
        ? toHtml(run)
        : format === "json"
          ? toJson(run, imageFiles)
          : format === "markdown"
            ? toMarkdown(run)
            : format === "csv"
              ? toCsv(run)
              : toJunit(run);
    const path = join(outDir, FILE_NAMES[format]);
    writeFileSync(path, body);
    written.push(path);
  }
  return written;
}
