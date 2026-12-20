import { resolve } from "node:path";
/** CLI side effects */
export interface CliIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env: NodeJS.ProcessEnv;
  cwd: string;
  /** Colour terminal support */
  color: boolean;
  /** Read all of standard input (for --token-stdin) */
  readStdin?: () => Promise<string>;
  /** Call fn on the first Ctrl+C; returns a function that removes the handler */
  onInterrupt?: (fn: () => void) => () => void;
}

export function processIO(): CliIO {
  return {
    stdout: (t) => process.stdout.write(t),
    stderr: (t) => process.stderr.write(t),
    env: process.env,
    cwd: process.cwd(),
    color: colorEnabled(process.env, Boolean(process.stdout.isTTY)),
    onInterrupt: (fn) => {
      process.once("SIGINT", fn);
      return () => process.removeListener("SIGINT", fn);
    },
    readStdin: async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk as Buffer));
      return Buffer.concat(chunks).toString("utf8");
    },
  };
}

/**
 * Colour output: FORCE_COLOR turns it on (CI logs are not a terminal but show colours) or off with 0/false,
 * NO_COLOR turns it off, otherwise only for a terminal that is not "dumb".
 */
export function colorEnabled(env: NodeJS.ProcessEnv, isTTY: boolean): boolean {
  const force = env.FORCE_COLOR;
  if (force !== undefined) return !["0", "false"].includes(force.trim().toLowerCase());
  if (env.NO_COLOR) return false;
  return isTTY && env.TERM !== "dumb";
}

/** Stable exit codes */
export const EXIT = {
  ok: 0,
  /** Check failed */
  failed: 1,
  /** Bad usage */
  usage: 2,
  /** Runtime error */
  error: 3,
  /** Stopped with Ctrl+C (128 + SIGINT) */
  interrupted: 130,
} as const;

/** Figma cache folder: PIXELCHECK_CACHE_DIR, or .pixelcheck-cache in the working folder */
export function cacheDirFor(io: Pick<CliIO, "cwd" | "env">): string {
  return resolve(io.cwd, io.env.PIXELCHECK_CACHE_DIR?.trim() || ".pixelcheck-cache");
}
