import type { CliIO } from "../../src/cli/io.js";

/** A CliIO that records output instead of printing it. */
export function memoryIO(cwd: string, env: NodeJS.ProcessEnv = {}): CliIO & { out: () => string; err: () => string } {
  let out = "";
  let err = "";
  return {
    stdout: (t) => {
      out += t;
    },
    stderr: (t) => {
      err += t;
    },
    env,
    cwd,
    color: false,
    out: () => out,
    err: () => err,
  };
}
