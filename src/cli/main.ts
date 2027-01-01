import { ConfigError, PixelCheckError } from "../errors.js";
import { pixelcheckVersion } from "../run/version.js";
import { closestMatch } from "../util/text.js";
import { type CompareDeps, compareCommand } from "./commands/compare.js";
import { type DoctorDeps, doctorCommand } from "./commands/doctor.js";
import { initCommand } from "./commands/init.js";
import { reportCommand } from "./commands/report.js";
import { cacheCommand } from "./commands/cache.js";
import { type SnapshotDeps, snapshotCommand } from "./commands/snapshot.js";
import { MAIN_HELP } from "./help.js";
import { type CliIO, EXIT } from "./io.js";

export type MainDeps = CompareDeps & SnapshotDeps & DoctorDeps;

const COMMANDS = ["compare", "snapshot", "init", "doctor", "report", "cache"];

/** CLI entry point */
export async function main(argv: string[], io: CliIO, deps: MainDeps = {}): Promise<number> {
  const [first, ...rest] = argv;
  try {
    if (first === undefined || first === "--help" || first === "-h" || first === "help") {
      io.stdout(MAIN_HELP);
      return EXIT.ok;
    }
    if (first === "--version" || first === "-V") {
      io.stdout(`${pixelcheckVersion()}\n`);
      return EXIT.ok;
    }
    switch (first) {
      case "compare":
        return await compareCommand(rest, io, deps);
      case "snapshot":
        return await snapshotCommand(rest, io, deps);
      case "init":
        return await initCommand(rest, io);
      case "doctor":
        return await doctorCommand(rest, io, deps);
      case "report":
        return await reportCommand(rest, io);
      case "cache":
        return await cacheCommand(rest, io);
      default:
        // Default compare command
        if (first.startsWith("-")) return await compareCommand(argv, io, deps);
        {
          const near = closestMatch(first, COMMANDS);
          throw new ConfigError(`Unknown command "${first}".`, `${near ? `Did you mean "${near}"? ` : ""}Commands: ${COMMANDS.join(", ")}.`);
        }
    }
  } catch (err) {
    return reportError(err, io);
  }
}

function reportError(err: unknown, io: CliIO): number {
  if (err instanceof PixelCheckError) {
    io.stderr(`pixelcheck: ${err.message}\n`);
    if (err.hint) io.stderr(`  ${err.hint}\n`);
    return err instanceof ConfigError ? EXIT.usage : EXIT.error;
  }
  const e = err as Error;
  io.stderr(`pixelcheck: unexpected error: ${e?.stack ?? String(err)}\n`);
  return EXIT.error;
}
