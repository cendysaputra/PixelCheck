import { relative } from "node:path";
import { ConfigError } from "../../errors.js";
import { DiskCache } from "../../figma/cache.js";
import { CACHE_OPTIONS, parseFlags } from "../args.js";
import { CACHE_HELP } from "../help.js";
import { cacheDirFor, type CliIO, EXIT } from "../io.js";

function size(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Show or empty the folder of cached Figma responses */
export async function cacheCommand(args: string[], io: CliIO): Promise<number> {
  const { values, positionals } = parseFlags(args, CACHE_OPTIONS, { allowPositionals: true });
  if (values.help) {
    io.stdout(CACHE_HELP);
    return EXIT.ok;
  }
  const action = positionals[0] ?? "info";
  if (positionals.length > 1 || !["info", "clear"].includes(action)) {
    throw new ConfigError(`Unknown cache action "${positionals.join(" ")}".`, "Use pixelcheck cache info or pixelcheck cache clear.");
  }
  const dir = cacheDirFor(io);
  const shown = relative(io.cwd, dir) || dir;
  // The TTL does not matter here: info and clear look at every file
  const cache = new DiskCache(dir, 1);
  if (action === "clear") {
    const removed = cache.clear();
    io.stdout(removed ? `Removed ${removed} cached Figma response${removed === 1 ? "" : "s"} from ${shown}.\n` : `Nothing cached in ${shown}.\n`);
    return EXIT.ok;
  }
  const { files, bytes } = cache.stats();
  io.stdout(files ? `${shown}: ${files} cached Figma response${files === 1 ? "" : "s"}, ${size(bytes)}.\n` : `Nothing cached in ${shown}.\n`);
  return EXIT.ok;
}
