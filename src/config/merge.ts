import { defaultConfig } from "./defaults.js";
import type { PixelCheckConfig, Tolerances, UserConfig } from "./types.js";

/** Merge user config over the defaults. Later layers win; tolerances merge per field. */
export function mergeConfig(...layers: Array<UserConfig | undefined>): PixelCheckConfig {
  const result = defaultConfig();
  for (const layer of layers) {
    if (!layer) continue;
    if (layer.outDir !== undefined) result.outDir = layer.outDir;
    if (layer.formats !== undefined) result.formats = [...layer.formats];
    if (layer.failOn !== undefined) result.failOn = layer.failOn;
    if (layer.disabledRules !== undefined) result.disabledRules = [...layer.disabledRules];
    if (layer.cacheMinutes !== undefined) result.cacheMinutes = layer.cacheMinutes;
    if (layer.visual) result.visual = { ...result.visual, ...stripUndefined(layer.visual) };
    if (layer.tolerances) {
      for (const [key, value] of Object.entries(layer.tolerances)) {
        const k = key as keyof Tolerances;
        if (!value || !(k in result.tolerances)) continue;
        result.tolerances[k] = { ...result.tolerances[k], ...stripUndefined(value) };
      }
    }
    if (layer.checks !== undefined) result.checks = layer.checks.map((c) => ({ ...c }));
  }
  return result;
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
