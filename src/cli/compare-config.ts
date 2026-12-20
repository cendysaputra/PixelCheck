import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { findConfigFile, loadConfigFile } from "../config/load.js";
import { mergeConfig } from "../config/merge.js";
import type { CheckConfig, PixelCheckConfig, ReportFormat, UserConfig } from "../config/types.js";
import { assertValidConfig } from "../config/validate.js";
import { ConfigError } from "../errors.js";
import type { Severity } from "../types.js";
import { parseHeaders, parseViewport, splitList } from "./args.js";

export interface CompareFlags {
  config?: string;
  url?: string;
  figma?: string;
  design?: string;
  name?: string;
  root?: string;
  viewport?: string;
  header?: string[];
  concurrency?: string;
  out?: string;
  format?: string[];
  "fail-on"?: string;
  "no-visual"?: boolean;
  "no-cache"?: boolean;
}

const FORMAT_ALIASES: Record<string, ReportFormat> = {
  html: "html",
  json: "json",
  md: "markdown",
  markdown: "markdown",
  junit: "junit",
  xml: "junit",
  csv: "csv",
};

/** Name from URL */
export function nameFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, "");
    const base = u.protocol === "file:" ? path.split("/").pop() ?? "page" : `${u.host}${path}`;
    return base.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "page";
  } catch {
    return "page";
  }
}

/** Resolve run config */
export function resolveCompareConfig(flags: CompareFlags, cwd: string, env: NodeJS.ProcessEnv): { config: PixelCheckConfig; file: string | null } {
  let file: string | null = null;
  if (flags.config) {
    file = resolve(cwd, flags.config);
    if (!existsSync(file)) throw new ConfigError(`Config file ${file} does not exist.`);
  } else {
    file = findConfigFile(cwd);
  }
  const fromFile: UserConfig = file ? loadConfigFile(file, env) : {};

  const fromFlags: UserConfig = {};
  if (flags.out) fromFlags.outDir = resolve(cwd, flags.out);
  const formats = splitList(flags.format);
  if (formats.length > 0) {
    fromFlags.formats = formats.map((f) => {
      const known = FORMAT_ALIASES[f.toLowerCase()];
      if (!known) throw new ConfigError(`Unknown report format "${f}".`, "Use html, json, markdown, junit or csv.");
      return known;
    });
  }
  if (flags["fail-on"]) fromFlags.failOn = flags["fail-on"] as Severity | "never";
  if (flags["no-visual"]) fromFlags.visual = { enabled: false };
  if (flags["no-cache"]) fromFlags.cacheMinutes = 0;
  if (flags.concurrency !== undefined) {
    if (!/^\d+$/.test(flags.concurrency.trim())) throw new ConfigError(`--concurrency "${flags.concurrency}" is not a whole number.`);
    fromFlags.concurrency = Number(flags.concurrency);
  }

  if (flags.url) {
    const check: CheckConfig = { name: flags.name ?? nameFromUrl(flags.url), url: flags.url };
    if (flags.figma) check.figma = flags.figma;
    if (flags.design) check.design = resolve(cwd, flags.design);
    if (flags.root) check.root = flags.root;
    fromFlags.checks = [check];
  } else if (flags.figma || flags.design || flags.root || flags.name) {
    throw new ConfigError("--figma, --design, --root and --name describe a one-off check and need --url too.");
  }

  const config = mergeConfig(fromFile, fromFlags);
  if (flags.viewport) {
    const viewport = parseViewport(flags.viewport);
    config.checks = config.checks.map((c) => ({ ...c, viewport }));
  }
  const headers = parseHeaders(flags.header);
  if (Object.keys(headers).length > 0) {
    config.checks = config.checks.map((c) => ({ ...c, headers: { ...c.headers, ...headers } }));
  }
  if (!isAbsolute(config.outDir)) config.outDir = resolve(cwd, config.outDir);
  if (config.checks.length === 0) {
    throw new ConfigError(
      file ? `${file} has no checks.` : "No pixelcheck.config.json here and no --url given.",
      "Run pixelcheck init to make a config, or pass --url and --figma.",
    );
  }
  assertValidConfig(config);
  return { config, file };
}
