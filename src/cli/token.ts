import type { CliIO } from "./io.js";

export interface TokenFlags {
  token?: string;
}

/** Figma token from --token or FIGMA_TOKEN, without the stray spaces and newlines that secrets and $(cat file) bring along */
export function resolveToken(flags: TokenFlags, io: Pick<CliIO, "env">): string | undefined {
  const raw = flags.token ?? io.env.FIGMA_TOKEN;
  const token = raw?.trim();
  return token ? token : undefined;
}
