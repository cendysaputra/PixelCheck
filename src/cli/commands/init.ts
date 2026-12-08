import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_FILE_NAMES } from "../../config/defaults.js";
import { ConfigError } from "../../errors.js";
import { INIT_OPTIONS, parseFlags } from "../args.js";
import { INIT_HELP } from "../help.js";
import { type CliIO, EXIT } from "../io.js";

/** Starter config: one check plus the options people change most. */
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
      hide: ["#cookie-banner", ".chat-widget"],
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
  writeFileSync(path, JSON.stringify(STARTER_CONFIG, null, 2) + "\n");
  io.stdout(
    `Wrote ${CONFIG_FILE_NAMES[0]}.\n` +
      "Next: set SITE_URL and FIGMA_TOKEN, paste your frame link into \"figma\", then run pixelcheck compare.\n",
  );
  return EXIT.ok;
}
