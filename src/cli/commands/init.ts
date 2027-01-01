import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_FILE_NAMES } from "../../config/defaults.js";
import { ConfigError } from "../../errors.js";
import { parseFigmaUrl } from "../../figma/url.js";
import { INIT_OPTIONS, parseFlags } from "../args.js";
import { nameFromUrl, normalizeUrlFlag } from "../compare-config.js";
import { INIT_HELP } from "../help.js";
import { type CliIO, EXIT } from "../io.js";

/** Starter config */
export const STARTER_CONFIG = {
  $schema: "./node_modules/pixelcheck/pixelcheck.schema.json",
  outDir: "pixelcheck-report",
  formats: ["html", "json"],
  failOn: "error",
  tolerances: {
    color: { warn: 2, error: 5 },
    position: { warn: 2, error: 8 },
    spacing: { warn: 2, error: 6 },
  },
  checks: [
    {
      name: "home",
      url: "${SITE_URL}/",
      figma: "https://www.figma.com/design/FILE_KEY/Name?node-id=1-2",
      hidePresets: ["cookie-banners", "chat-widgets"],
      hide: ["#promo-popup"],
      ignoreLayers: ["Annotations/*", "Grid"],
    },
  ],
};

export async function initCommand(args: string[], io: CliIO): Promise<number> {
  const { values } = parseFlags(args, INIT_OPTIONS);
  if (values.help) {
    io.stdout(INIT_HELP);
    return EXIT.ok;
  }
  const path = join(io.cwd, CONFIG_FILE_NAMES[0]!);
  if (existsSync(path) && !values.force) {
    throw new ConfigError(`${CONFIG_FILE_NAMES[0]} already exists.`, "Use --force to overwrite it.");
  }
  const config = structuredClone(STARTER_CONFIG);
  const first = config.checks[0]!;
  if (values.url) {
    first.url = normalizeUrlFlag(values.url, io.cwd);
    first.name = nameFromUrl(first.url);
  }
  if (values.figma) {
    try {
      if (!parseFigmaUrl(values.figma).nodeId) throw new Error("no node");
    } catch {
      throw new ConfigError(`--figma "${values.figma}" is not a link to a Figma frame.`, "In Figma, right click the frame > Copy link to selection.");
    }
    first.figma = values.figma;
  }
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
  const ignored = addToGitignore(io.cwd, [".pixelcheck-cache/", `${STARTER_CONFIG.outDir}/`]);
  io.stdout(
    `Wrote ${CONFIG_FILE_NAMES[0]}.\n` +
      (ignored.length ? `Added ${ignored.join(" and ")} to .gitignore.\n` : "") +
      `Next: ${[
        !values.url && "set SITE_URL",
        "set FIGMA_TOKEN",
        !values.figma && 'paste your frame link into "figma"',
      ]
        .filter(Boolean)
        .join(", ")}, then run pixelcheck compare.\n`,
  );
  return EXIT.ok;
}

/** Add the cache and report folders to an existing .gitignore; returns the lines added */
export function addToGitignore(dir: string, entries: string[]): string[] {
  const path = join(dir, ".gitignore");
  if (!existsSync(path)) return [];
  const text = readFileSync(path, "utf8");
  const have = new Set(text.split(/\r?\n/).map((l) => l.trim().replace(/^\//, "").replace(/\/$/, "")));
  const missing = entries.filter((e) => !have.has(e.replace(/\/$/, "")));
  if (missing.length === 0) return [];
  const prefix = text.length > 0 && !text.endsWith("\n") ? "\n" : "";
  appendFileSync(path, `${prefix}${missing.join("\n")}\n`);
  return missing;
}
