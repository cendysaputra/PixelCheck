import type { CheckConfig } from "../config/types.js";
import { ConfigError } from "../errors.js";
import { fetchDesign } from "../figma/fetch-design.js";
import { type DesignSnapshot, filterIgnoredLayers, loadSnapshot } from "../figma/snapshot.js";
import { matchesAny } from "../util/glob.js";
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
  return { ...snapshot, nodes };
}
