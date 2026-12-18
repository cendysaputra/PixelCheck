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
}

export function processIO(): CliIO {
  return {
    stdout: (t) => process.stdout.write(t),
    stderr: (t) => process.stderr.write(t),
    env: process.env,
    cwd: process.cwd(),
    color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== "dumb",
    readStdin: async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk as Buffer));
      return Buffer.concat(chunks).toString("utf8");
    },
  };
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
} as const;
