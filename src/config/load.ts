import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { ConfigError } from "../errors.js";
import { CONFIG_FILE_NAMES } from "./defaults.js";
import type { UserConfig } from "./types.js";

/** Find the first config file name that exists in `dir`. */
export function findConfigFile(dir: string): string | null {
  for (const name of CONFIG_FILE_NAMES) {
    const path = join(dir, name);
    if (existsSync(path)) return path;
  }
  return null;
}

/** Replace ${VAR} with environment values, so secrets stay out of the file. */
export function expandEnv(value: string, env: NodeJS.ProcessEnv = process.env): string {
  return value.replace(/\$\{([A-Z0-9_]+)\}/gi, (_, name: string) => {
    const v = env[name];
    if (v === undefined) throw new ConfigError(`Environment variable ${name} is not set.`, `Set it or remove \${${name}} from the config.`);
    return v;
  });
}

function expandDeep<T>(value: T, env: NodeJS.ProcessEnv): T {
  if (typeof value === "string") return expandEnv(value, env) as T;
  if (Array.isArray(value)) return value.map((v) => expandDeep(v, env)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expandDeep(v, env)])) as T;
  }
  return value;
}

/** Read and parse a config file. Relative paths inside it resolve against the file's folder. */
export function loadConfigFile(path: string, env: NodeJS.ProcessEnv = process.env): UserConfig {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    throw new ConfigError(`Cannot read config file ${path}.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new ConfigError(`Config file ${path} is not valid JSON: ${(err as Error).message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ConfigError(`Config file ${path} must contain a JSON object.`);
  }
  const config = expandDeep(parsed as UserConfig, env);
  const base = dirname(resolve(path));
  if (config.outDir && !isAbsolute(config.outDir)) config.outDir = resolve(base, config.outDir);
  for (const check of config.checks ?? []) {
    if (check.design && !isAbsolute(check.design)) check.design = resolve(base, check.design);
  }
  return config;
}
