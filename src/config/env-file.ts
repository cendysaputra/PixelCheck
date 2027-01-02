import { readFileSync } from "node:fs";
import { ConfigError } from "../errors.js";

/**
 * Read a .env file: KEY=value lines, optional "export ", # comments, and values in single, double or back
 * quotes. Quoted values may run over several lines (a certificate, a JSON cookie); double quotes understand
 * \n, \r, \t, \" and a doubled backslash. Nothing is run or expanded.
 */
export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  // Windows Notepad saves "UTF-8" with a byte order mark, which would hide the first variable
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const rest = m[2]!;
    const quote = rest[0];
    if (quote === '"' || quote === "'" || quote === "`") {
      const quoted = readQuoted(lines, i, lines[i]!.indexOf(rest) + 1, quote);
      if (quoted) {
        out[m[1]!] = quoted.value;
        i = quoted.endLine;
        continue;
      }
    }
    // Unquoted (or a quote that never closes): a # after a space starts a comment
    out[m[1]!] = rest.replace(/\s+#.*$/, "").trim();
  }
  return out;
}

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", '"': '"', "\\": "\\" };

/** The quoted value starting at lines[line][from], up to its closing quote on this or a later line */
function readQuoted(lines: string[], line: number, from: number, quote: string): { value: string; endLine: number } | null {
  let value = "";
  for (let l = line, pos = from; l < lines.length; l++, pos = 0) {
    const text = lines[l]!;
    for (let c = pos; c < text.length; c++) {
      const ch = text[c]!;
      if (quote === '"' && ch === "\\" && c + 1 < text.length) {
        const next = text[c + 1]!;
        value += ESCAPES[next] ?? `\\${next}`;
        c++;
      } else if (ch === quote) {
        return { value, endLine: l };
      } else {
        value += ch;
      }
    }
    value += "\n";
  }
  return null;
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
