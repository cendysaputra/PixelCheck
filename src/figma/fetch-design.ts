import { createHash } from "node:crypto";
import { FigmaError } from "../errors.js";
import { type Logger, silentLogger } from "../util/logger.js";
import type { FigmaNodesResponse } from "./api-types.js";
import { DiskCache } from "./cache.js";
import { FigmaClient, type FigmaClientOptions } from "./client.js";
import { normalizeFrame } from "./normalize.js";
import { type DesignSnapshot, SNAPSHOT_VERSION } from "./snapshot.js";
import { parseFigmaUrl } from "./url.js";

export interface FetchDesignOptions {
  token: string;
  /** Include PNG render */
  withImage?: boolean;
  cacheDir?: string;
  cacheMinutes?: number;
  client?: FigmaClient;
  clientOptions?: Partial<FigmaClientOptions>;
  logger?: Logger;
  now?: () => Date;
}

/** Fetch Figma frame */
export async function fetchDesign(figmaUrl: string, options: FetchDesignOptions): Promise<DesignSnapshot> {
  const log = options.logger ?? silentLogger;
  const { fileKey, nodeId } = parseFigmaUrl(figmaUrl);
  if (!nodeId) {
    throw new FigmaError(
      "The Figma link points at the whole file, not a frame.",
      undefined,
      "Select the frame in Figma, right click > Copy link to selection, and use that link.",
    );
  }
  const client = options.client ?? new FigmaClient({ token: options.token, ...options.clientOptions });
  const cache = new DiskCache(options.cacheDir ?? ".pixelcheck-cache", options.cacheMinutes ?? 0);
  const pruned = cache.prune();
  if (pruned > 0) log.debug(`Removed ${pruned} old Figma cache files`);

  // A token only sees the files it was shared, so each token gets its own entries
  const scope = tokenScope(options.token);
  const nodesKey = `nodes:${scope}:${fileKey}:${nodeId}`;
  let response = cache.getJson<FigmaNodesResponse>(nodesKey);
  if (response) {
    log.debug(`Using cached Figma nodes for ${nodeId}`);
  } else {
    log.info(`Fetching Figma frame ${nodeId} from file ${fileKey}`);
    response = await client.getNodes(fileKey, [nodeId]);
    cache.setJson(nodesKey, response);
  }

  const frame = response.nodes[nodeId]?.document;
  if (!frame) throw new FigmaError(`Node ${nodeId} was not found in file ${fileKey}.`, 404);
  const box = frame.absoluteBoundingBox;
  if (!box) throw new FigmaError(`Node ${nodeId} ("${frame.name}") has no size. Link a frame, not a page.`);

  const snapshot: DesignSnapshot = {
    version: SNAPSHOT_VERSION,
    source: {
      fileKey,
      nodeId,
      fileName: response.name,
      lastModified: response.lastModified,
      fetchedAt: (options.now?.() ?? new Date()).toISOString(),
    },
    frame: { name: frame.name, width: box.width, height: box.height },
    nodes: normalizeFrame(frame, { styles: response.nodes[nodeId]?.styles }),
  };

  if (options.withImage) {
    // "abs": rendered with use_absolute_bounds; renders cached before that had room for shadows around them
    const imageKey = `image:abs:${scope}:${fileKey}:${nodeId}:${response.version}`;
    let png = cache.getBuffer(imageKey);
    if (!png) {
      const urls = await client.getImageUrls(fileKey, [nodeId], { format: "png", scale: 1 });
      const url = urls[nodeId];
      if (url) {
        png = await client.download(url);
        cache.setBuffer(imageKey, png);
      } else {
        // Figma renders nothing for an empty or hidden frame, or one too big to render; the layer
        // checks still work, only the pixel diff needs the picture
        log.warn(`Figma returned no render for "${frame.name}" (${nodeId}); the pixel diff is skipped. Hidden, empty and very large frames are not rendered.`);
      }
    }
    if (png) snapshot.image = png.toString("base64");
  }

  log.debug(`Normalized ${snapshot.nodes.length} design nodes`);
  return snapshot;
}

/** Short one-way fingerprint of the token for cache keys; the token itself is never written to disk */
export function tokenScope(token: string): string {
  return createHash("sha256").update(`pixelcheck:${token}`).digest("hex").slice(0, 16);
}
