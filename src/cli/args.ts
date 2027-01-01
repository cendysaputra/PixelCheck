import { type ParseArgsConfig, parseArgs } from "node:util";
import { ConfigError } from "../errors.js";

export const COMPARE_OPTIONS = {
  config: { type: "string", short: "c" },
  "env-file": { type: "string" },
  url: { type: "string", short: "u" },
  figma: { type: "string", short: "f" },
  design: { type: "string", short: "d" },
  name: { type: "string", short: "n" },
  root: { type: "string" },
  viewport: { type: "string" },
  header: { type: "string", multiple: true },
  only: { type: "string", multiple: true },
  skip: { type: "string", multiple: true },
  concurrency: { type: "string", short: "j" },
  retries: { type: "string" },
  browser: { type: "string" },
  out: { type: "string", short: "o" },
  format: { type: "string", multiple: true },
  "fail-on": { type: "string" },
  "no-visual": { type: "boolean" },
  "no-cache": { type: "boolean" },
  "dry-run": { type: "boolean" },
  annotations: { type: "boolean" },
  "no-annotations": { type: "boolean" },
  token: { type: "string" },
  "token-stdin": { type: "boolean" },
  "max-issues": { type: "string" },
  "show-info": { type: "boolean" },
  open: { type: "boolean" },
  baseline: { type: "string" },
  "fail-on-new": { type: "boolean" },
  watch: { type: "string", multiple: true },
  quiet: { type: "boolean", short: "q" },
  verbose: { type: "boolean", short: "v" },
  help: { type: "boolean", short: "h" },
} as const;

export const SNAPSHOT_OPTIONS = {
  figma: { type: "string", short: "f" },
  out: { type: "string", short: "o" },
  all: { type: "boolean" },
  config: { type: "string", short: "c" },
  "env-file": { type: "string" },
  only: { type: "string", multiple: true },
  skip: { type: "string", multiple: true },
  "no-image": { type: "boolean" },
  "ignore-layer": { type: "string", multiple: true },
  token: { type: "string" },
  "token-stdin": { type: "boolean" },
  quiet: { type: "boolean", short: "q" },
  help: { type: "boolean", short: "h" },
} as const;

export const REPORT_OPTIONS = {
  from: { type: "string", multiple: true },
  out: { type: "string", short: "o" },
  format: { type: "string", multiple: true },
  "fail-on": { type: "string" },
  quiet: { type: "boolean", short: "q" },
  help: { type: "boolean", short: "h" },
} as const;

export const INIT_OPTIONS = {
  force: { type: "boolean" },
  url: { type: "string", short: "u" },
  figma: { type: "string", short: "f" },
  help: { type: "boolean", short: "h" },
} as const;

type Options = NonNullable<ParseArgsConfig["options"]>;
type Parsed<O extends Options> = ReturnType<typeof parseArgs<{ args: string[]; options: O; allowPositionals: true; strict: true }>>;

export const CACHE_OPTIONS = {
  help: { type: "boolean", short: "h" },
} as const;

/** Parse CLI flags; bare words are refused unless the command takes them (allowPositionals) */
export function parseFlags<const O extends Options>(args: string[], options: O, settings: { allowPositionals?: boolean } = {}): Parsed<O> {
  let parsed: Parsed<O>;
  try {
    parsed = parseArgs({ args, options, allowPositionals: true, strict: true });
  } catch (err) {
    throw new ConfigError((err as Error).message.replace(/^TypeError \[[A-Z_]+\]: /, ""), "Run pixelcheck --help for the options.");
  }
  // No command takes bare words; ignoring them would run something other than what was typed
  const extra = parsed.positionals[0];
  if (extra !== undefined && !settings.allowPositionals) {
    const isUrl = /^(https?:\/\/|localhost\b|\d+\.\d+\.\d+\.\d+)/i.test(extra);
    throw new ConfigError(
      `Unexpected argument "${extra}".`,
      isUrl && "url" in options ? `Pass a page with --url ${extra}.` : "Run pixelcheck --help for the options.",
    );
  }
  return parsed;
}

/** Parse viewport size */
export function parseViewport(value: string): { width: number; height: number } {
  // "1440x900", "1440 x 900", "1440×900" and "1440x900px" all mean the same size
  const m = /^(\d{2,5})(?:px)?(?:\s*[x×*,]\s*(\d{2,5})(?:px)?)?$/i.exec(value.trim());
  if (!m) throw new ConfigError(`Viewport "${value}" is not WIDTHxHEIGHT, e.g. 1440x900.`);
  return { width: Number(m[1]), height: m[2] ? Number(m[2]) : 900 };
}

/** Split list flags */
export function splitList(values: string[] | undefined): string[] {
  return (values ?? []).flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
}

/** Parse "Name: value" header flags */
export function parseHeaders(values: string[] | undefined): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const raw of values ?? []) {
    const at = raw.indexOf(":");
    const name = at > 0 ? raw.slice(0, at).trim() : "";
    if (!name) throw new ConfigError(`Header "${raw}" is not "Name: value".`, 'Example: --header "x-preview-key: abc123"');
    headers[name] = raw.slice(at + 1).trim();
  }
  return headers;
}
