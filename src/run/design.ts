import type { CheckConfig } from "../config/types.js";
import { ConfigError } from "../errors.js";
import { fetchDesign } from "../figma/fetch-design.js";
import { type DesignSnapshot, filterIgnoredLayers, loadSnapshot } from "../figma/snapshot.js";
import type { Logger } from "../util/logger.js";

export interface LoadDesignOptions {
  /** Figma personal access token; needed only when the check uses a Figma link. */
  token?: string;
  withImage: boolean;
  cacheDir?: string;
  cacheMinutes?: number;
  logger?: Logger;
  /** Swap in a fake for tests. */
  fetch?: typeof fetchDesign;
}

/** Get a check's design from its snapshot file or from Figma, with ignored layers removed. */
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
  return { ...snapshot, nodes: filterIgnoredLayers(snapshot.nodes, check.ignoreLayers) };
}
