import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FigmaNode, FigmaNodesResponse } from "../../src/figma/api-types.js";

export const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures");

export function readFixture(...parts: string[]): string {
  return readFileSync(join(FIXTURES, ...parts), "utf8");
}

export function landingNodes(): FigmaNodesResponse {
  return JSON.parse(readFixture("figma", "landing-nodes.json")) as FigmaNodesResponse;
}

export function landingFrame(): FigmaNode {
  const doc = landingNodes().nodes["1:2"]?.document;
  if (!doc) throw new Error("fixture missing frame 1:2");
  return doc;
}
