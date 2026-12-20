import { readFileSync } from "node:fs";
import { ConfigError } from "../errors.js";

/**
 * Read a .env file: KEY=value lines, optional "export ", # comments, and values in single or double
 * quotes (double quotes understand \n). Nothing is run or expanded.
 */
export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  // Windows Notepad saves "UTF-8" with a byte order mark, which would hide the first variable
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let value = m[2]!;
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.lastIndexOf(quote) > 0) {
      value = value.slice(1, value.lastIndexOf(quote));
      if (quote === '"') value = value.replace(/\\n/g, "\n").replace(/\\"/g, '"');
    } else {
      // Unquoted: a # after a space starts a comment
      value = value.replace(/\s+#.*$/, "").trim();
    }
    out[m[1]!] = value;
  }
  return out;
}

/** Environment with the file's variables added; variables already set win, as with dotenv */
export function withEnvFile(path: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ConfigError(`Cannot read env file ${path}.`);
  }
  return { ...parseEnvFile(text), ...env };
}
