import { defaultConfig } from "./defaults.js";
import type { CheckConfig, CheckDefaults, PixelCheckConfig, Tolerances, UserConfig } from "./types.js";

/** Merge config layers */
export function mergeConfig(...layers: Array<UserConfig | undefined>): PixelCheckConfig {
  const result = defaultConfig();
  let defaults: CheckDefaults = {};
  for (const layer of layers) {
    if (!layer) continue;
    if (layer.outDir !== undefined) result.outDir = layer.outDir;
    if (layer.formats !== undefined) result.formats = [...layer.formats];
    if (layer.failOn !== undefined) result.failOn = layer.failOn;
    if (layer.disabledRules !== undefined) result.disabledRules = [...layer.disabledRules];
    if (layer.cacheMinutes !== undefined) result.cacheMinutes = layer.cacheMinutes;
    if (layer.concurrency !== undefined) result.concurrency = layer.concurrency;
    if (layer.visual) result.visual = { ...result.visual, ...stripUndefined(layer.visual) };
    if (layer.tolerances) {
      for (const [key, value] of Object.entries(layer.tolerances)) {
        const k = key as keyof Tolerances;
        if (!value || !(k in result.tolerances)) continue;
        result.tolerances[k] = { ...result.tolerances[k], ...stripUndefined(value) };
      }
    }
    if (layer.defaults && typeof layer.defaults === "object") defaults = applyDefaults(layer.defaults, defaults);
    if (layer.checks !== undefined) result.checks = layer.checks.map((c) => ({ ...c }));
  }
  if (Object.keys(defaults).length > 0) result.checks = result.checks.map((c) => applyDefaults(c, defaults));
  return result;
}

const LIST_KEYS = ["hide", "ignore", "ignoreLayers"] as const;

/** A check on top of shared defaults: its own values win, lists are joined, headers and selectors merged */
export function applyDefaults<T extends CheckDefaults | CheckConfig>(check: T, defaults: CheckDefaults): T {
  const out = { ...stripUndefined(defaults), ...stripUndefined(check) } as T & CheckDefaults;
  for (const key of LIST_KEYS) {
    const a = defaults[key];
    const b = check[key];
    if (Array.isArray(a) && Array.isArray(b)) out[key] = [...new Set([...a, ...b])];
  }
  for (const key of ["headers", "selectors"] as const) {
    const a = defaults[key];
    const b = check[key];
    if (isPlainObject(a) && isPlainObject(b)) out[key] = { ...a, ...b };
  }
  return out;
}

function isPlainObject(v: unknown): v is Record<string, string> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
