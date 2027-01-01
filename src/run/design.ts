import type { CheckConfig } from "../config/types.js";
import { ConfigError } from "../errors.js";
import { fetchDesign } from "../figma/fetch-design.js";
import { type DesignSnapshot, filterIgnoredLayers, loadSnapshot } from "../figma/snapshot.js";
import { matchesAny } from "../util/glob.js";
import { closestMatch } from "../util/text.js";
import type { Logger } from "../util/logger.js";

export interface LoadDesignOptions {
  /** Figma access token */
  token?: string;
  withImage: boolean;
  cacheDir?: string;
  cacheMinutes?: number;
  logger?: Logger;
  /** Fake fetch hook */
  fetch?: typeof fetchDesign;
}

/** Patterns that match none of the names but are close to one of them, with the pattern they were likely meant as */
export function typos(patterns: string[] | undefined, names: string[]): Array<{ pattern: string; suggestion: string }> {
  const out: Array<{ pattern: string; suggestion: string }> = [];
  for (const pattern of patterns ?? []) {
    if (names.some((n) => matchesAny(n, [pattern]))) continue;
    // Compare the part before the first * with the start of each name
    const star = pattern.search(/[*?]/);
    const head = star === -1 ? pattern : pattern.slice(0, star);
    if (head.length < 3) continue;
    // Starts of names a little shorter or longer than the typed part too, so a dropped or added letter still lines up
    const starts = star === -1 ? names : names.flatMap((n) => [-2, -1, 0, 1, 2].map((d) => n.slice(0, Math.max(1, head.length + d))));
    const near = closestMatch(head, [...new Set(starts)]);
    if (near) out.push({ pattern, suggestion: near + (star === -1 ? "" : pattern.slice(star)) });
  }
  return out;
}

/** Load check design */
export async function loadDesign(check: CheckConfig, options: LoadDesignOptions): Promise<DesignSnapshot> {
  let snapshot: DesignSnapshot;
  if (check.design) {
    snapshot = loadSnapshot(check.design);
  } else if (check.figma) {
    if (!options.token) {
      throw new ConfigError(
        `Check "${check.name}" uses a Figma link but no token was given.`,
        "Set FIGMA_TOKEN (Figma > Settings > Security > Personal access tokens, scope file_content:read), or point the check at a snapshot with `design`.",
      );
    }
    snapshot = await (options.fetch ?? fetchDesign)(check.figma, {
      token: options.token,
      withImage: options.withImage,
      cacheDir: options.cacheDir,
      cacheMinutes: options.cacheMinutes,
      logger: options.logger,
    });
  } else {
    throw new ConfigError(`Check "${check.name}" needs either a figma link or a design snapshot.`);
  }
  const nodes = filterIgnoredLayers(snapshot.nodes, check.ignoreLayers).map((n) =>
    n.type === "text" && matchesAny(n.name, check.dynamicText) ? { ...n, dynamicText: true } : n,
  );
  // An entry that matches nothing does nothing without a word. Shared entries often name layers that
  // only some frames have, so only the ones that look like a typo of a layer name are reported.
  const layers = snapshot.nodes.filter((n) => n.depth > 0);
  const texts = layers.filter((n) => n.type === "text");
  const unusedPatterns = [
    ...typos(check.ignoreLayers, layers.map((n) => n.name)),
    ...typos(check.dynamicText, texts.map((n) => n.name)),
  ];
  return { ...snapshot, nodes, ...(unusedPatterns.length > 0 ? { unusedPatterns } : {}) };
}
