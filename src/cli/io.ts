/** What the CLI touches outside itself, so commands can be tested without a real terminal. */
export interface CliIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  env: NodeJS.ProcessEnv;
  cwd: string;
  /** Whether stdout is a terminal that understands colours. */
  color: boolean;
}

export function processIO(): CliIO {
  return {
    stdout: (t) => process.stdout.write(t),
    stderr: (t) => process.stderr.write(t),
    env: process.env,
    cwd: process.cwd(),
    color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== "dumb",
  };
}

/** Exit codes, kept stable for CI scripts. */
export const EXIT = {
  ok: 0,
  /** At least one check failed at the failOn level. */
  failed: 1,
  /** Bad arguments or config. */
  usage: 2,
  /** Figma, the browser or the network went wrong. */
  error: 3,
} as const;
