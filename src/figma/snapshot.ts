import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { PixelCheckError } from "../errors.js";
import type { DesignNode } from "../types.js";
import { matchesAny } from "../util/glob.js";

export const SNAPSHOT_VERSION = 1;

/** Saved design snapshot */
export interface DesignSnapshot {
  version: number;
  source: {
    fileKey: string;
    nodeId: string;
    fileName?: string;
    lastModified?: string;
    fetchedAt: string;
  } | null;
  frame: { name: string; width: number; height: number };
  nodes: DesignNode[];
  /** Base64 frame render */
  image?: string;
  /** Set by loadDesign, never saved: ignoreLayers and dynamicText entries that match no layer but look like a typo of one */
  unusedPatterns?: Array<{ pattern: string; suggestion: string }>;
}

export function saveSnapshot(path: string, snapshot: DesignSnapshot): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(snapshot, null, 2) + "\n");
}

export function loadSnapshot(path: string): DesignSnapshot {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new PixelCheckError(`Cannot read design snapshot ${path}: ${(err as Error).message}`);
  }
  return assertSnapshot(data, path);
}

export function assertSnapshot(data: unknown, label = "snapshot"): DesignSnapshot {
  const s = data as Partial<DesignSnapshot> | null;
  if (!s || typeof s !== "object") throw new PixelCheckError(`${label} is not a design snapshot.`);
  if (s.version !== SNAPSHOT_VERSION) {
    throw new PixelCheckError(
      `${label} has version ${String(s.version)}, expected ${SNAPSHOT_VERSION}.`,
      "Create it again with `pixelcheck snapshot`.",
    );
  }
  if (!s.frame || !Array.isArray(s.nodes)) throw new PixelCheckError(`${label} is missing frame or nodes.`);
  return s as DesignSnapshot;
}

/** Filter ignored layers */
export function filterIgnoredLayers(nodes: DesignNode[], patterns: string[] | undefined): DesignNode[] {
  if (!patterns || patterns.length === 0) return nodes;
  const dropped = new Set<string>();
  const kept: DesignNode[] = [];
  for (const node of nodes) {
    const parentDropped = node.parentId !== null && dropped.has(node.parentId);
    if (node.depth > 0 && (parentDropped || matchesAny(node.name, patterns))) {
      dropped.add(node.id);
      continue;
    }
    kept.push(node);
  }
  return kept;
}
