import { ConfigError } from "../errors.js";
import type { CliIO } from "./io.js";

export interface TokenFlags {
  token?: string;
  "token-stdin"?: boolean;
}

/**
 * Figma token from --token-stdin, --token or FIGMA_TOKEN, without the stray
 * spaces and newlines that secrets and $(cat file) bring along.
 */
export async function resolveToken(flags: TokenFlags, io: Pick<CliIO, "env" | "readStdin">): Promise<string | undefined> {
  let raw: string | undefined;
  if (flags["token-stdin"]) {
    if (flags.token !== undefined) throw new ConfigError("Use either --token or --token-stdin, not both.");
    if (!io.readStdin) throw new ConfigError("--token-stdin cannot read input here.");
    raw = await io.readStdin();
    if (!raw.trim()) throw new ConfigError("--token-stdin read nothing.", "Pipe the token in, e.g. pixelcheck compare --token-stdin < token.txt");
  } else {
    raw = flags.token ?? io.env.FIGMA_TOKEN;
  }
  const token = raw?.trim();
  return token ? token : undefined;
}

/** Printed when --token is used: the value shows up in the process list and shell history */
export const TOKEN_FLAG_WARNING =
  "[warn] --token is visible to other users in the process list and stays in your shell history. Prefer FIGMA_TOKEN or --token-stdin.\n";
