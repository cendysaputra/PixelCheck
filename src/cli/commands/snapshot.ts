import { join, relative, resolve } from "node:path";
import { ConfigError } from "../../errors.js";
import { fetchDesign } from "../../figma/fetch-design.js";
import { filterIgnoredLayers, saveSnapshot } from "../../figma/snapshot.js";
import { createLogger } from "../../util/logger.js";
import { parseFlags, SNAPSHOT_OPTIONS } from "../args.js";
import { SNAPSHOT_HELP } from "../help.js";
import { type CliIO, EXIT } from "../io.js";
import { resolveToken, TOKEN_FLAG_WARNING } from "../token.js";

export interface SnapshotDeps {
  fetch?: typeof fetchDesign;
}

export async function snapshotCommand(args: string[], io: CliIO, deps: SnapshotDeps = {}): Promise<number> {
  const { values } = parseFlags(args, SNAPSHOT_OPTIONS);
  if (values.help) {
    io.stdout(SNAPSHOT_HELP);
    return EXIT.ok;
  }
  if (!values.figma) throw new ConfigError("snapshot needs --figma <frame link>.", "Run pixelcheck snapshot --help.");
  if (!values.out) throw new ConfigError("snapshot needs --out <file>, e.g. designs/home.json.");
  const token = await resolveToken(values, io);
  if (values.token !== undefined && !values.quiet) io.stderr(TOKEN_FLAG_WARNING);
  if (!token) {
    throw new ConfigError(
      "No Figma token.",
      "Set FIGMA_TOKEN (Figma > Settings > Security > Personal access tokens, scope file_content:read).",
    );
  }
  const logger = createLogger({ level: values.quiet ? "error" : "info", write: (line) => io.stderr(line + "\n") });
  const snapshot = await (deps.fetch ?? fetchDesign)(values.figma, {
    token,
    withImage: !values["no-image"],
    cacheDir: join(io.cwd, ".pixelcheck-cache"),
    cacheMinutes: 0,
    logger,
  });
  snapshot.nodes = filterIgnoredLayers(snapshot.nodes, values["ignore-layer"]);
  const out = resolve(io.cwd, values.out);
  saveSnapshot(out, snapshot);
  if (!values.quiet) {
    io.stdout(
      `Saved "${snapshot.frame.name}" (${snapshot.nodes.length} layers${snapshot.image ? ", with render" : ""}) to ${relative(io.cwd, out) || out}\n`,
    );
  }
  return EXIT.ok;
}
