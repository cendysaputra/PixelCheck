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
    if (layer.severity) result.severity = { ...result.severity, ...layer.severity };
    if (layer.cacheMinutes !== undefined) result.cacheMinutes = layer.cacheMinutes;
    if (layer.concurrency !== undefined) result.concurrency = layer.concurrency;
    if (layer.retries !== undefined) result.retries = layer.retries;
    if (layer.visual) result.visual = { ...result.visual, ...stripUndefined(layer.visual) };
    if (layer.tolerances) {
      for (const [key, value] of Object.entries(layer.tolerances)) {
        const k = key as keyof Tolerances;
        if (!value) continue;
        // Unknown names are kept so validation can name them instead of silently ignoring a typo
        result.tolerances[k] = { ...result.tolerances[k], ...stripUndefined(value) };
      }
    }
    if (layer.defaults && typeof layer.defaults === "object") defaults = applyDefaults(layer.defaults, defaults);
    if (layer.checks !== undefined) result.checks = layer.checks.map((c) => ({ ...c }));
  }
  if (Object.keys(defaults).length > 0) result.checks = result.checks.map((c) => applyDefaults(c, defaults));
  result.checks = result.checks.flatMap(expandVariants);
  return result;
}

/**
 * A check with variants becomes one check per variant, named "<check>-<variant>", each variant's
 * options laid over the check's like a check over defaults. A malformed variants value is kept as it
 * is so validation can explain it.
 */
export function expandVariants(check: CheckConfig): CheckConfig[] {
  const { variants, ...base } = check;
  if (variants === undefined) return [check];
  if (!Array.isArray(variants) || variants.length === 0 || variants.some((v) => !v || typeof v !== "object" || typeof v.name !== "string" || !v.name.trim())) {
    return [check];
  }
  return variants.map(({ name, ...own }) => ({ ...applyDefaults(own as CheckConfig, base as CheckDefaults), name: `${base.name}-${name.trim()}` }));
}

const LIST_KEYS = ["hide", "remove", "hidePresets", "ignore", "ignoreLayers", "dynamicText", "disabledRules", "block"] as const;

/** A check on top of shared defaults: its own values win, lists are joined, headers and selectors merged */
export function applyDefaults<T extends CheckDefaults | CheckConfig>(check: T, defaults: CheckDefaults): T {
  const out = { ...stripUndefined(defaults), ...stripUndefined(check) } as T & CheckDefaults;
  for (const key of LIST_KEYS) {
    const a = defaults[key];
    const b = check[key];
    if (Array.isArray(a) && Array.isArray(b)) (out as Record<string, unknown>)[key] = [...new Set<string>([...a, ...b])];
  }
  // Accepted differences from defaults and from the check both hold
  if (Array.isArray(defaults.accept) && Array.isArray(check.accept)) out.accept = [...defaults.accept, ...check.accept];
  for (const key of ["headers", "selectors", "cookies"] as const) {
    const a = defaults[key];
    const b = check[key];
    if (isPlainObject(a) && isPlainObject(b)) out[key] = { ...a, ...b };
  }
  const baseTol = defaults.tolerances;
  const ownTol = check.tolerances;
  if (baseTol && ownTol && typeof baseTol === "object" && typeof ownTol === "object") {
    const merged: NonNullable<CheckDefaults["tolerances"]> = { ...baseTol };
    for (const [k, v] of Object.entries(ownTol)) {
      const key = k as keyof typeof merged;
      merged[key] = { ...merged[key], ...v };
    }
    out.tolerances = merged;
  }
  return out;
}

function isPlainObject(v: unknown): v is Record<string, string> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/**
 * One user config on top of another (for "extends"): plain options are replaced, tolerances and visual
 * are merged field by field, defaults are combined like a check on top of defaults, and checks are
 * replaced only when the top config lists its own.
 */
export function combineUserConfigs(base: UserConfig, top: UserConfig): UserConfig {
  const out: UserConfig = { ...base, ...stripUndefined(top) };
  if (base.visual || top.visual) out.visual = { ...base.visual, ...top.visual };
  if (base.severity || top.severity) out.severity = { ...base.severity, ...top.severity };
  if (base.tolerances || top.tolerances) {
    const tolerances: NonNullable<UserConfig["tolerances"]> = { ...base.tolerances };
    for (const [key, value] of Object.entries(top.tolerances ?? {})) {
      const k = key as keyof Tolerances;
      tolerances[k] = { ...tolerances[k], ...value };
    }
    out.tolerances = tolerances;
  }
  if (base.defaults && top.defaults) out.defaults = applyDefaults(top.defaults, base.defaults);
  out.checks = top.checks ?? base.checks;
  if (out.checks === undefined) delete out.checks;
  return out;
}
