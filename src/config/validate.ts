import { ConfigError } from "../errors.js";
import type { PixelCheckConfig, ReportFormat } from "./types.js";

const FORMATS: ReportFormat[] = ["html", "json", "markdown", "junit"];
const FAIL_ON = ["error", "warning", "info", "never"];

/** List config problems */
export function findConfigProblems(config: PixelCheckConfig): string[] {
  const problems: string[] = [];

  for (const f of config.formats) {
    if (!FORMATS.includes(f)) problems.push(`Unknown report format "${f}". Use one of: ${FORMATS.join(", ")}.`);
  }
  if (!FAIL_ON.includes(config.failOn)) {
    problems.push(`failOn must be one of: ${FAIL_ON.join(", ")}.`);
  }
  for (const [name, t] of Object.entries(config.tolerances)) {
    if (!(t.warn >= 0) || !(t.error >= 0)) problems.push(`Tolerance "${name}" must not be negative.`);
    else if (t.warn > t.error) problems.push(`Tolerance "${name}": warn (${t.warn}) is larger than error (${t.error}).`);
  }
  if (!(config.visual.threshold >= 0 && config.visual.threshold <= 1)) {
    problems.push("visual.threshold must be between 0 and 1.");
  }
  if (!(config.visual.maxDiffPercent >= 0 && config.visual.maxDiffPercent <= 100)) {
    problems.push("visual.maxDiffPercent must be between 0 and 100.");
  }
  if (!(config.cacheMinutes >= 0)) problems.push("cacheMinutes must not be negative.");

  const names = new Set<string>();
  config.checks.forEach((check, i) => {
    const label = check.name ? `Check "${check.name}"` : `Check #${i + 1}`;
    if (!check.name) problems.push(`${label} needs a name.`);
    else if (names.has(check.name)) problems.push(`${label} is defined twice.`);
    names.add(check.name);

    if (!check.url) problems.push(`${label} needs a url.`);
    else if (!isHttpUrl(check.url) && !check.url.startsWith("file:")) {
      problems.push(`${label}: url must start with http://, https:// or file:.`);
    }
    if (!check.figma && !check.design) problems.push(`${label} needs either "figma" (frame URL) or "design" (snapshot file).`);
    if (check.viewport && (!(check.viewport.width > 0) || !(check.viewport.height > 0))) {
      problems.push(`${label}: viewport width and height must be positive.`);
    }
    if (check.delay !== undefined && check.delay < 0) problems.push(`${label}: delay must not be negative.`);
    if (check.root !== undefined && !check.root.trim()) problems.push(`${label}: root must be a CSS selector, not empty.`);
  });

  return problems;
}

/** Assert valid config */
export function assertValidConfig(config: PixelCheckConfig): void {
  const problems = findConfigProblems(config);
  if (problems.length > 0) {
    throw new ConfigError(`Invalid configuration:\n  - ${problems.join("\n  - ")}`);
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
