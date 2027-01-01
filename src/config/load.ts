import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { ConfigError } from "../errors.js";
import { closestMatch } from "../util/text.js";
import { CONFIG_FILE_NAMES } from "./defaults.js";
import { combineUserConfigs } from "./merge.js";
import type { UserConfig } from "./types.js";

/** Options a config file may set */
export const TOP_LEVEL_KEYS = ["$schema", "outDir", "formats", "failOn", "tolerances", "disabledRules", "severity", "visual", "cacheMinutes", "concurrency", "retries", "extends", "defaults", "checks"];

/** Find config file */
export function findConfigFile(dir: string): string | null {
  for (const name of CONFIG_FILE_NAMES) {
    const path = join(dir, name);
    if (existsSync(path)) return path;
  }
  return null;
}

/** Expand env variables */
export function expandEnv(value: string, env: NodeJS.ProcessEnv = process.env): string {
  // ${NAME}, or ${NAME:-fallback} which uses the fallback when NAME is unset or empty
  return value.replace(/\$\{([A-Z0-9_]+)(?::-([^}]*))?\}/gi, (_, name: string, fallback: string | undefined) => {
    const v = env[name];
    if (fallback !== undefined) return v === undefined || v === "" ? fallback : v;
    if (v === undefined) throw new ConfigError(`Environment variable ${name} is not set.`, `Set it, give a fallback with \${${name}:-value}, or remove it from the config.`);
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

/** Load config file, with the files it extends */
export function loadConfigFile(path: string, env: NodeJS.ProcessEnv = process.env, seen: string[] = [], dropChecks = false): UserConfig {
  const full = resolve(path);
  if (seen.includes(full)) throw new ConfigError(`Config files extend each other in a loop: ${[...seen, full].join(" -> ")}.`);
  let raw: string;
  try {
    // Editors on Windows may save with a byte order mark, which JSON.parse refuses
    raw = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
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
  const shape = parsed as Record<string, unknown>;
  const unknown = Object.keys(shape).filter((k) => !TOP_LEVEL_KEYS.includes(k));
  if (unknown.length > 0) {
    const lines = unknown.map((k) => {
      const near = closestMatch(k, TOP_LEVEL_KEYS);
      return near ? `"${k}" (did you mean "${near}"?)` : `"${k}"`;
    });
    throw new ConfigError(`Config file ${path} has unknown option${unknown.length === 1 ? "" : "s"} ${lines.join(", ")}.`, `Known options: ${TOP_LEVEL_KEYS.filter((k) => k !== "$schema").join(", ")}.`);
  }
  if (shape.checks !== undefined && (!Array.isArray(shape.checks) || shape.checks.some((c) => !c || typeof c !== "object" || Array.isArray(c)))) {
    throw new ConfigError(`Config file ${path}: "checks" must be a list of objects.`);
  }
  for (const key of ["formats", "disabledRules"]) {
    if (shape[key] !== undefined && !Array.isArray(shape[key])) throw new ConfigError(`Config file ${path}: "${key}" must be a list.`);
  }
  if (shape.extends !== undefined && typeof shape.extends !== "string") throw new ConfigError(`Config file ${path}: "extends" must be the path of another config file.`);
  if (shape.outDir !== undefined && typeof shape.outDir !== "string") throw new ConfigError(`Config file ${path}: "outDir" must be a folder path.`);
  for (const key of ["tolerances", "visual", "defaults", "severity"]) {
    const v = shape[key];
    if (v !== undefined && (!v || typeof v !== "object" || Array.isArray(v))) throw new ConfigError(`Config file ${path}: "${key}" must be an object.`);
  }
  // A child config that lists its own checks replaces these: don't expand ${NAME} in checks nobody will run
  const own = dropChecks ? { ...(parsed as UserConfig), checks: undefined } : (parsed as UserConfig);
  const config = expandDeep(own, env);
  const base = dirname(resolve(path));
  if (config.outDir && !isAbsolute(config.outDir)) config.outDir = resolve(base, config.outDir);
  const variants = (config.checks ?? []).flatMap((c) => (Array.isArray(c.variants) ? c.variants.filter((v) => v && typeof v === "object") : []));
  const withPaths: Array<{ design?: unknown; storageState?: unknown }> = [...(config.checks ?? []), ...variants, ...(config.defaults ? [config.defaults] : [])];
  for (const check of withPaths) {
    // A design that is not text is reported by the config check
    if (typeof check.design === "string" && check.design && !isAbsolute(check.design)) check.design = resolve(base, check.design);
    if (typeof check.storageState === "string" && check.storageState && !isAbsolute(check.storageState)) {
      check.storageState = resolve(base, check.storageState);
    }
  }
  if (typeof config.extends === "string") {
    const parentPath = resolve(base, config.extends);
    const parent = loadConfigFile(parentPath, env, [...seen, full], dropChecks || config.checks !== undefined);
    const { extends: _done, ...own } = config;
    return combineUserConfigs(parent, own);
  }
  return config;
}
