import { join, relative, resolve } from "node:path";
import { withEnvFile } from "../../config/env-file.js";
import { ConfigError, PixelCheckError } from "../../errors.js";
import { selectChecks } from "../../run/run.js";
import { resolveCompareConfig } from "../compare-config.js";
import { fetchDesign } from "../../figma/fetch-design.js";
import { type DesignSnapshot, filterIgnoredLayers, loadSnapshot, saveSnapshot } from "../../figma/snapshot.js";
import { createLogger } from "../../util/logger.js";
import { parseFlags, SNAPSHOT_OPTIONS, splitList } from "../args.js";
import { SNAPSHOT_HELP } from "../help.js";
import { cacheDirFor, type CliIO, EXIT } from "../io.js";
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
  if (values["env-file"]) io = { ...io, env: withEnvFile(resolve(io.cwd, values["env-file"]), io.env) };
  if (values.all) return snapshotAll(values, io, deps);
  // These only choose checks from the config, which a single snapshot does not read
  const configOnly = (["only", "config"] as const).filter((k) => values[k as keyof typeof values] !== undefined);
  if (configOnly.length > 0) {
    throw new ConfigError(`--${configOnly[0]} only works with --all.`, "Use --all to refresh the snapshots listed in the config.");
  }
  if (!values.figma) throw new ConfigError("snapshot needs --figma <frame link>, or --all to refresh the snapshots in the config.", "Run pixelcheck snapshot --help.");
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
    cacheDir: cacheDirFor(io),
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

type SnapshotValues = ReturnType<typeof parseFlags<typeof SNAPSHOT_OPTIONS>>["values"];

/** Refresh the snapshot of every check that has both a figma link and a design file */
async function snapshotAll(values: SnapshotValues, io: CliIO, deps: SnapshotDeps): Promise<number> {
  if (values.figma || values.out) throw new ConfigError("--all takes the links and files from the config; leave out --figma and --out.");
  const { config, file } = resolveCompareConfig({ config: values.config }, io.cwd, io.env);
  const checks = selectChecks(config, splitList(values.only), splitList(values.skip)).filter((c) => c.figma && c.design);
  if (checks.length === 0) {
    throw new ConfigError(`No check in ${file ?? "the config"} has both "figma" and "design".`, "Give a check its frame link and the snapshot file to keep it in.");
  }
  const token = await resolveToken(values, io);
  if (values.token !== undefined && !values.quiet) io.stderr(TOKEN_FLAG_WARNING);
  if (!token) {
    throw new ConfigError("No Figma token.", "Set FIGMA_TOKEN (Figma > Settings > Security > Personal access tokens, scope file_content:read).");
  }
  const logger = createLogger({ level: values.quiet ? "error" : "info", write: (line) => io.stderr(line + "\n") });
  let failed = 0;
  let saved = 0;
  let unchanged = 0;
  // Checks that share a snapshot file (variants, sections of one frame) refresh it once
  const byFile = new Map<string, typeof checks>();
  for (const check of checks) byFile.set(resolve(check.design!), [...(byFile.get(resolve(check.design!)) ?? []), check]);
  const jobs = [...byFile.values()];
  // A few frames at a time: quicker than one by one, and gentle with Figma's rate limits
  const results: Array<{ ok: true; text: string; changed: boolean } | { ok: false; error: unknown }> = new Array(jobs.length);
  let next = 0;
  const work = async () => {
    while (next < jobs.length) {
      const i = next++;
      const [first, ...others] = jobs[i]!;
      const check = first!;
      try {
        const snapshot = await (deps.fetch ?? fetchDesign)(check.figma!, {
          token,
          withImage: !values["no-image"],
          cacheDir: cacheDirFor(io),
          cacheMinutes: 0,
          logger,
        });
        const where = relative(io.cwd, check.design!) || check.design!;
        const names = [check.name, ...others.map((c) => c.name)].join(", ");
        if (sameDesign(check.design!, snapshot)) {
          results[i] = { ok: true, changed: false, text: `${names}: "${snapshot.frame.name}" has not changed, ${where} kept as it is\n` };
        } else {
          saveSnapshot(check.design!, snapshot);
          results[i] = { ok: true, changed: true, text: `${names}: saved "${snapshot.frame.name}" to ${where}\n` };
        }
      } catch (error) {
        results[i] = { ok: false, error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, work));
  // Reported in config order, whatever order the fetches finished in
  for (const [i, result] of results.entries()) {
    if (result.ok) {
      if (result.changed) saved++;
      else unchanged++;
      if (!values.quiet) io.stdout(result.text);
      continue;
    }
    const err = result.error;
    if (!(err instanceof PixelCheckError) || err instanceof ConfigError) throw err;
    failed++;
    io.stderr(`pixelcheck: ${jobs[i]![0]!.name}: ${err.message}\n`);
  }
  if (checks.length > 1 && !values.quiet) {
    io.stdout(`\n${saved} updated, ${unchanged} unchanged${failed ? `, ${failed} failed` : ""}.\n`);
  }
  return failed > 0 ? EXIT.error : EXIT.ok;
}

/** True when the file already holds this design, apart from when it was fetched; keeps unchanged snapshots out of git diffs */
function sameDesign(path: string, fresh: DesignSnapshot): boolean {
  let old: DesignSnapshot;
  try {
    old = loadSnapshot(path);
  } catch {
    return false;
  }
  const strip = (s: DesignSnapshot) => JSON.stringify({ ...s, source: s.source ? { ...s.source, fetchedAt: "" } : null });
  return strip(old) === strip(fresh);
}
