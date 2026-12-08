import { FigmaError } from "../errors.js";

export interface FigmaTarget {
  fileKey: string;
  /** Node id in API form ("12:34"). Null when the URL points at the whole file. */
  nodeId: string | null;
}

/**
 * Parse a Figma share URL such as
 * https://www.figma.com/design/AbC123/Landing?node-id=12-34
 * Also accepts /file/, /proto/ and branch URLs, and a bare "fileKey:nodeId" string.
 */
export function parseFigmaUrl(input: string): FigmaTarget {
  const value = input.trim();
  const bare = /^([A-Za-z0-9]{10,})(?:[#:@](\d+[:-]\d+))?$/.exec(value);
  if (bare && !value.includes("/")) {
    return { fileKey: bare[1] ?? "", nodeId: bare[2] ? normalizeNodeId(bare[2]) : null };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FigmaError(`"${input}" is not a Figma URL.`, undefined, "Copy the link from Figma with right click > Copy link to selection.");
  }
  if (!/(^|\.)figma\.com$/.test(url.hostname)) {
    throw new FigmaError(`"${url.hostname}" is not figma.com.`);
  }
  const parts = url.pathname.split("/").filter(Boolean);
  const kindIndex = parts.findIndex((p) => ["file", "design", "proto", "board"].includes(p));
  if (kindIndex === -1 || !parts[kindIndex + 1]) {
    throw new FigmaError(`Cannot find a file key in ${input}.`);
  }
  let fileKey = parts[kindIndex + 1] ?? "";
  const branchIndex = parts.indexOf("branch");
  if (branchIndex !== -1 && parts[branchIndex + 1]) fileKey = parts[branchIndex + 1] ?? fileKey;

  const nodeParam = url.searchParams.get("node-id");
  return { fileKey, nodeId: nodeParam ? normalizeNodeId(nodeParam) : null };
}

/** URLs use "12-34", the API uses "12:34". */
export function normalizeNodeId(id: string): string {
  return decodeURIComponent(id).replace(/-/g, ":");
}

/** Build a link back to a node in Figma, for reports. */
export function figmaNodeLink(fileKey: string, nodeId: string): string {
  return `https://www.figma.com/design/${fileKey}/?node-id=${nodeId.replace(/:/g, "-")}`;
}
