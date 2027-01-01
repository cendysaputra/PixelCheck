import { FigmaError } from "../errors.js";

export interface FigmaTarget {
  fileKey: string;
  /** API node id */
  nodeId: string | null;
}

/** Parse Figma URL */
export function parseFigmaUrl(input: string): FigmaTarget {
  const value = input.trim();
  const bare = /^([A-Za-z0-9]{10,})(?:[#:@](\d+[:-]\d+))?$/.exec(value);
  if (bare && !value.includes("/")) {
    return { fileKey: bare[1] ?? "", nodeId: bare[2] ? normalizeNodeId(bare[2]) : null };
  }

  let url: URL;
  try {
    // A link typed or pasted without its https:// still names the file
    url = new URL(/^(www\.)?figma\.com\//i.test(value) ? `https://${value}` : value);
  } catch {
    throw new FigmaError(`"${input}" is not a Figma URL.`, undefined, "Copy the link from Figma with right click > Copy link to selection.");
  }
  if (!/(^|\.)figma\.com$/.test(url.hostname)) {
    throw new FigmaError(`"${url.hostname}" is not figma.com.`);
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "make") {
    throw new FigmaError(
      `${input} is a Figma Make file, which holds code rather than design frames.`,
      undefined,
      "Link a frame in a Figma Design file: select it, then right click > Copy link to selection.",
    );
  }
  if (parts[0] === "community" && parts[1] === "file") {
    throw new FigmaError(
      `${input} is a Figma Community page, and the Figma API cannot read Community files directly.`,
      undefined,
      "Open it in Figma, duplicate it to your drafts, then link a frame in that copy with right click > Copy link to selection.",
    );
  }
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

/** Normalize node id */
export function normalizeNodeId(id: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(id);
  } catch {
    throw new FigmaError(`"${id}" is not a valid Figma node id.`, undefined, "Copy the link from Figma with right click > Copy link to selection.");
  }
  return decoded.replace(/-/g, ":");
}

/** Figma node link */
export function figmaNodeLink(fileKey: string, nodeId: string): string {
  return `https://www.figma.com/design/${encodeURIComponent(fileKey)}/?node-id=${encodeURIComponent(nodeId.replace(/:/g, "-"))}`;
}
