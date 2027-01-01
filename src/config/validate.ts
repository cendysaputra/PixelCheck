import { HIDE_PRESET_NAMES } from "../capture/presets.js";
import { ConfigError } from "../errors.js";
import { parseFigmaUrl } from "../figma/url.js";
import { closestMatch } from "../util/text.js";
import type { IssueKind } from "../types.js";
import { DEFAULT_TOLERANCES } from "./defaults.js";
import type { CheckConfig, PixelCheckConfig, ReportFormat } from "./types.js";

const FORMATS: ReportFormat[] = ["html", "json", "markdown", "junit", "csv", "css"];
const FAIL_ON = ["error", "warning", "info", "never"];

/** List config problems */
export function findConfigProblems(config: PixelCheckConfig): string[] {
  const problems: string[] = topLevelTypeProblems(config);
  // Later checks compare with numbers and would let "false" or "60" through by type coercion
  if (problems.length > 0) return problems;

  for (const f of config.formats) {
    if (!FORMATS.includes(f)) problems.push(`Unknown report format "${f}". Use one of: ${FORMATS.join(", ")}.`);
  }
  if (!FAIL_ON.includes(config.failOn)) {
    problems.push(`failOn must be one of: ${FAIL_ON.join(", ")}.`);
  }
  const toleranceNames = Object.keys(DEFAULT_TOLERANCES);
  for (const [name, t] of Object.entries(config.tolerances)) {
    if (!toleranceNames.includes(name)) {
      // A misspelt name was silently ignored, so the default tolerance stayed in use
      const near = closestMatch(name, toleranceNames);
      problems.push(`tolerances: unknown name "${name}"${near ? ` (did you mean "${near}"?)` : ""}.`);
      continue;
    }
    if (!(t.warn >= 0) || !(t.error >= 0)) problems.push(`Tolerance "${name}" must not be negative.`);
    else if (t.warn > t.error) problems.push(`Tolerance "${name}": warn (${t.warn}) is larger than error (${t.error}).`);
  }
  for (const key of Object.keys(config.visual)) {
    if (!VISUAL_KEYS.includes(key)) {
      const near = closestMatch(key, VISUAL_KEYS);
      problems.push(`visual: unknown option "${key}"${near ? ` (did you mean "${near}"?)` : ""}.`);
    }
  }
  if (!(config.visual.threshold >= 0 && config.visual.threshold <= 1)) {
    problems.push("visual.threshold must be between 0 and 1.");
  }
  if (!(config.visual.maxDiffPercent >= 0 && config.visual.maxDiffPercent <= 100)) {
    problems.push("visual.maxDiffPercent must be between 0 and 100.");
  }
  if (!(config.cacheMinutes >= 0)) problems.push("cacheMinutes must not be negative.");
  problems.push(...ruleProblems(config.disabledRules));
  for (const [kind, level] of Object.entries(config.severity ?? {})) {
    if (!(ISSUE_KINDS as readonly string[]).includes(kind)) {
      const near = closestMatch(kind, ISSUE_KINDS);
      problems.push(`severity: unknown issue kind "${kind}"${near ? ` (did you mean "${near}"?)` : ""}.`);
    } else if (!["error", "warning", "info"].includes(level as string)) {
      problems.push(`severity.${kind} must be "error", "warning" or "info".`);
    }
  }
  if (!Number.isInteger(config.concurrency) || config.concurrency < 1 || config.concurrency > 16) {
    problems.push("concurrency must be a whole number from 1 to 16.");
  }
  if (!Number.isInteger(config.retries) || config.retries < 0 || config.retries > 5) problems.push("retries must be a whole number from 0 to 5.");

  const names = new Set<string>();
  config.checks.forEach((check, i) => {
    const label = check.name ? `Check "${check.name}"` : `Check #${i + 1}`;
    if (!check.name) problems.push(`${label} needs a name.`);
    else if (names.has(check.name)) problems.push(`${label} is defined twice.`);
    names.add(check.name);

    // Variants are expanded into checks of their own; one still here had the wrong shape
    if ("variants" in check) problems.push(`${label}: variants must be a list of objects, each with a name, e.g. [{ "name": "mobile", "viewport": { "width": 390, "height": 844 } }].`);
    for (const key of Object.keys(check)) {
      if (key === "variants" || CHECK_KEYS.includes(key as keyof CheckConfig)) continue;
      const near = closestMatch(key, CHECK_KEYS);
      problems.push(`${label}: unknown option "${key}"${near ? ` (did you mean "${near}"?)` : ""}.`);
    }

    const typeProblems = checkFieldTypes(check as unknown as Record<string, unknown>);
    if (typeProblems.length > 0) {
      // Later checks assume these types
      for (const p of typeProblems) problems.push(`${label}: ${p}`);
      return;
    }

    if (!check.url) problems.push(`${label} needs a url.`);
    else if (!isHttpUrl(check.url) && !check.url.startsWith("file:")) {
      problems.push(`${label}: url must start with http://, https:// or file:.`);
    }
    if (!check.figma && !check.design) problems.push(`${label} needs either "figma" (frame URL) or "design" (snapshot file).`);
    else if (check.figma && !check.design) {
      const linkProblem = figmaLinkProblem(check.figma);
      if (linkProblem) problems.push(`${label}: ${linkProblem}`);
    }
    if (check.mobile === true && check.viewport && check.viewport.width > 1366) {
      problems.push(`${label}: mobile opens the page as a phone, but the viewport is ${check.viewport.width}px wide; give it a phone or tablet size such as { "width": 390, "height": 844 }.`);
    }
    if (check.viewport && (!(check.viewport.width > 0) || !(check.viewport.height > 0))) {
      problems.push(`${label}: viewport width and height must be positive.`);
    } else if (check.viewport && (check.viewport.width > MAX_VIEWPORT || check.viewport.height > MAX_VIEWPORT)) {
      // 14400 for 1440 is the usual slip; such a window would also take a huge amount of memory
      problems.push(`${label}: viewport ${check.viewport.width}×${check.viewport.height} is larger than ${MAX_VIEWPORT} pixels; check for an extra zero.`);
    }
    for (const key of ["hide", "remove", "click", "ignore"] as const) {
      if (check[key]?.some((sel) => !sel.trim())) problems.push(`${label}: ${key} has an empty selector.`);
    }
    for (const [layer, sel] of Object.entries(check.selectors ?? {})) {
      if (!sel.trim()) problems.push(`${label}: selectors maps "${layer}" to an empty selector.`);
    }
    if (check.waitFor !== undefined && !check.waitFor.trim()) problems.push(`${label}: waitFor must be a CSS selector, not empty.`);
    if (check.delay !== undefined && check.delay < 0) problems.push(`${label}: delay must not be negative.`);
    if (check.timeout !== undefined && check.timeout < 1000) problems.push(`${label}: timeout is in milliseconds and must be at least 1000.`);
    for (const p of checkToleranceProblems(check.tolerances, config.tolerances)) problems.push(`${label}: ${p}`);
    for (const p of ruleProblems(check.disabledRules)) problems.push(`${label}: ${p}`);
    for (const p of acceptProblems(check.accept)) problems.push(`${label}: ${p}`);
    if (check.failOn !== undefined && !FAIL_ON.includes(check.failOn as string)) problems.push(`${label}: failOn must be one of: ${FAIL_ON.join(", ")}.`);
    for (const name of check.hidePresets ?? []) {
      if (typeof name !== "string" || !(HIDE_PRESET_NAMES as string[]).includes(name)) {
        const near = typeof name === "string" ? closestMatch(name, HIDE_PRESET_NAMES) : undefined;
        problems.push(`${label}: unknown hide preset "${String(name)}"${near ? ` (did you mean "${near}"?)` : ""}. Presets: ${HIDE_PRESET_NAMES.join(", ")}.`);
      }
    }
    if (check.locale !== undefined && !isLocale(check.locale)) problems.push(`${label}: locale "${check.locale}" is not a language tag like "en-US" or "id-ID".`);
    if (check.root !== undefined && !check.root.trim()) problems.push(`${label}: root must be a CSS selector, not empty.`);
    if (check.timezone !== undefined && !isTimeZone(check.timezone)) problems.push(`${label}: timezone "${check.timezone}" is not a time zone like "Asia/Jakarta" or "UTC".`);
  });

  return problems;
}

const VISUAL_KEYS = ["enabled", "threshold", "maxDiffPercent"];

/** Wrong value types at the top level of the config */
function topLevelTypeProblems(config: PixelCheckConfig): string[] {
  const out: string[] = [];
  const c = config as unknown as Record<string, unknown>;
  const visual = (c.visual ?? {}) as Record<string, unknown>;
  if (typeof c.outDir !== "string") out.push("outDir must be text.");
  if (!Array.isArray(c.formats) || c.formats.some((f) => typeof f !== "string")) out.push("formats must be a list of report formats.");
  if (typeof c.failOn !== "string") out.push(`failOn must be one of: ${FAIL_ON.join(", ")}.`);
  if (!Array.isArray(c.disabledRules)) out.push("disabledRules must be a list of issue kinds.");
  if (typeof visual.enabled !== "boolean") out.push("visual.enabled must be true or false.");
  for (const key of ["threshold", "maxDiffPercent"]) {
    if (typeof visual[key] !== "number") out.push(`visual.${key} must be a number.`);
  }
  for (const key of ["cacheMinutes", "concurrency", "retries"]) {
    if (typeof c[key] !== "number") out.push(`${key} must be a number.`);
  }
  for (const [name, t] of Object.entries((c.tolerances ?? {}) as Record<string, Record<string, unknown>>)) {
    if (!t || typeof t !== "object" || typeof t.warn !== "number" || typeof t.error !== "number") {
      out.push(`Tolerance "${name}" needs numbers for warn and error.`);
    }
  }
  return out;
}

/** Widest or tallest browser window a check may ask for */
const MAX_VIEWPORT = 10_000;

/** Assert valid config */
export function assertValidConfig(config: PixelCheckConfig): void {
  const problems = findConfigProblems(config);
  if (problems.length > 0) {
    throw new ConfigError(`Invalid configuration:\n  - ${problems.join("\n  - ")}`);
  }
}

/** Options a check may set */
export const CHECK_KEYS: Array<keyof CheckConfig> = [
  "name",
  "url",
  "figma",
  "design",
  "root",
  "viewport",
  "hide",
  "remove",
  "hidePresets",
  "ignore",
  "ignoreLayers",
  "dynamicText",
  "selectors",
  "click",
  "waitFor",
  "delay",
  "timeout",
  "headers",
  "auth",
  "storageState",
  "colorScheme",
  "locale",
  "timezone",
  "block",
  "cookies",
  "mobile",
  "browser",
  "tolerances",
  "disabledRules",
  "accept",
  "failOn",
];

const STRING_FIELDS = ["name", "url", "figma", "design", "root", "waitFor", "storageState", "locale", "timezone"];
const LIST_FIELDS = ["hide", "remove", "hidePresets", "click", "ignore", "ignoreLayers", "dynamicText", "block"];

/** Every issue kind, for checking disabledRules */
export const ISSUE_KINDS = [
  "color",
  "background",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "text-content",
  "text-transform",
  "font-style",
  "text-decoration",
  "text-align",
  "position",
  "size",
  "spacing",
  "padding",
  "radius",
  "border",
  "shadow",
  "image",
  "missing",
  "visual",
] as const satisfies readonly IssueKind[];

// Does not compile when a new IssueKind is missing from ISSUE_KINDS
const allKindsListed: Exclude<IssueKind, (typeof ISSUE_KINDS)[number]> extends never ? true : never = true;
void allKindsListed;

/** Wrong value types in a check */
function checkFieldTypes(check: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const key of STRING_FIELDS) {
    if (check[key] !== undefined && typeof check[key] !== "string") out.push(`${key} must be text.`);
  }
  for (const key of LIST_FIELDS) {
    const v = check[key];
    if (v !== undefined && (!Array.isArray(v) || v.some((x) => typeof x !== "string"))) out.push(`${key} must be a list of selectors.`);
  }
  const sel = check.selectors;
  if (sel !== undefined && (!sel || typeof sel !== "object" || Array.isArray(sel) || Object.values(sel).some((x) => typeof x !== "string"))) {
    out.push("selectors must map layer names to CSS selectors.");
  }
  const headers = check.headers;
  if (
    headers !== undefined &&
    (!headers || typeof headers !== "object" || Array.isArray(headers) || Object.values(headers).some((x) => typeof x !== "string"))
  ) {
    out.push("headers must map header names to text values.");
  } else if (headers) {
    for (const [name, value] of Object.entries(headers as Record<string, string>)) {
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) out.push(`header name "${name}" is not valid.`);
      else if (/[\r\n]/.test(value)) out.push(`header ${name} must be on one line.`);
    }
  }
  const cookies = check.cookies;
  if (cookies !== undefined && (!cookies || typeof cookies !== "object" || Array.isArray(cookies) || Object.values(cookies).some((x) => typeof x !== "string"))) {
    out.push("cookies must map cookie names to text values.");
  } else if (cookies) {
    for (const [name, value] of Object.entries(cookies as Record<string, string>)) {
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) out.push(`cookie name "${name}" is not valid.`);
      else if (/[;\r\n]/.test(value)) out.push(`cookie ${name} must not contain ; or a line break.`);
    }
  }
  if (check.mobile !== undefined && typeof check.mobile !== "boolean") out.push("mobile must be true or false.");
  if (check.colorScheme !== undefined && check.colorScheme !== "light" && check.colorScheme !== "dark") out.push('colorScheme must be "light" or "dark".');
  if (check.browser !== undefined && !["chromium", "firefox", "webkit"].includes(check.browser as string)) {
    out.push(`browser "${String(check.browser)}" is not one of chromium, firefox or webkit${/safari/i.test(String(check.browser)) ? ' (Safari is "webkit")' : ""}.`);
  }
  const auth = check.auth as Record<string, unknown> | undefined;
  if (auth !== undefined && (!auth || typeof auth !== "object" || typeof auth.username !== "string" || typeof auth.password !== "string")) {
    out.push("auth needs a text username and password.");
  }
  if (check.delay !== undefined && (typeof check.delay !== "number" || !Number.isFinite(check.delay))) out.push("delay must be a number of milliseconds.");
  if (check.timeout !== undefined && (typeof check.timeout !== "number" || !Number.isFinite(check.timeout))) out.push("timeout must be a number of milliseconds.");
  const vp = check.viewport as Record<string, unknown> | undefined;
  if (vp !== undefined && (!vp || typeof vp !== "object" || typeof vp.width !== "number" || typeof vp.height !== "number")) {
    out.push("viewport needs numeric width and height.");
  }
  return out;
}

/** An IANA time zone the browser knows */
function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value.trim().length > 0;
  } catch {
    return false;
  }
}

/** Problems in a check's accept list */
export function acceptProblems(accept: unknown): string[] {
  if (accept === undefined) return [];
  if (!Array.isArray(accept)) return ['accept must be a list like [{ "layer": "Hero Title", "kind": "letter-spacing", "reason": "…" }].'];
  const out: string[] = [];
  accept.forEach((entry, i) => {
    const where = `accept[${i}]`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return void out.push(`${where} must be an object with a layer, selector and/or kind.`);
    const e = entry as Record<string, unknown>;
    const unknown = Object.keys(e).filter((k) => !["layer", "selector", "kind", "reason"].includes(k));
    if (unknown.length) out.push(`${where}: unknown option${unknown.length === 1 ? "" : "s"} ${unknown.map((k) => `"${k}"`).join(", ")}; use layer, selector, kind and reason.`);
    if (e.layer === undefined && e.kind === undefined && e.selector === undefined) out.push(`${where} needs a layer, a selector or a kind; an empty entry would accept every issue.`);
    if (e.selector !== undefined && (typeof e.selector !== "string" || !e.selector.trim())) out.push(`${where}: selector must be the element's selector as the report shows it (* matches anything).`);
    if (e.layer !== undefined && (typeof e.layer !== "string" || !e.layer.trim())) out.push(`${where}: layer must be a layer name (* matches anything).`);
    if (e.reason !== undefined && typeof e.reason !== "string") out.push(`${where}: reason must be text.`);
    if (e.kind !== undefined && !(ISSUE_KINDS as readonly unknown[]).includes(e.kind)) {
      const near = typeof e.kind === "string" ? closestMatch(e.kind, ISSUE_KINDS) : undefined;
      out.push(`${where}: unknown issue kind "${String(e.kind)}"${near ? ` (did you mean "${near}"?)` : ""}.`);
    }
  });
  return out;
}

/** Unknown issue kinds in a disabledRules list */
export function ruleProblems(rules: unknown): string[] {
  if (rules === undefined) return [];
  if (!Array.isArray(rules)) return ["disabledRules must be a list of issue kinds."];
  return rules
    .filter((r) => !(ISSUE_KINDS as readonly unknown[]).includes(r))
    .map((r) => {
      const near = typeof r === "string" ? closestMatch(r, ISSUE_KINDS) : undefined;
      return `unknown issue kind "${String(r)}" in disabledRules${near ? ` (did you mean "${near}"?)` : ""}.`;
    });
}

/** Problems in a check's own tolerances, after laying them over the top-level ones */
function checkToleranceProblems(own: CheckConfig["tolerances"], base: PixelCheckConfig["tolerances"]): string[] {
  if (own === undefined) return [];
  if (!own || typeof own !== "object" || Array.isArray(own)) return ["tolerances must be an object."];
  const out: string[] = [];
  for (const [name, t] of Object.entries(own)) {
    if (!(name in base)) {
      const near = closestMatch(name, Object.keys(base));
      out.push(`unknown tolerance "${name}"${near ? ` (did you mean "${near}"?)` : ""}.`);
      continue;
    }
    const merged = { ...base[name as keyof typeof base], ...t };
    if (!(merged.warn >= 0) || !(merged.error >= 0)) out.push(`tolerance "${name}" must not be negative.`);
    else if (merged.warn > merged.error) out.push(`tolerance "${name}": warn (${merged.warn}) is larger than error (${merged.error}).`);
  }
  return out;
}

/** What is wrong with a Figma frame link, caught before the browser starts */
function figmaLinkProblem(link: string): string | undefined {
  try {
    if (!parseFigmaUrl(link).nodeId) return "the figma link points at the whole file; use Copy link to selection on the frame.";
  } catch (err) {
    return (err as Error).message;
  }
  return undefined;
}

function isLocale(value: string): boolean {
  try {
    return Intl.getCanonicalLocales(value).length === 1;
  } catch {
    return false;
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
