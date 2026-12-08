import type { Summary } from "../compare/summary.js";
import type { DesignSnapshot } from "../figma/snapshot.js";
import type { Issue, Rect, Severity } from "../types.js";

export interface MatchSummary {
  designId: string;
  designName: string;
  selector: string;
  method: "hint" | "selector" | "text" | "geometry";
  score: number;
}

export interface CheckImages {
  /** Figma render of the frame. */
  design?: Buffer;
  /** Page screenshot (cropped to the frame when a design image exists). */
  page: Buffer;
  /** Pixel diff heatmap. */
  diff?: Buffer;
  /** Design and page mixed 50/50. */
  overlay?: Buffer;
}

export interface CheckReport {
  name: string;
  url: string;
  finalUrl: string;
  title: string;
  design: {
    source: DesignSnapshot["source"];
    frame: DesignSnapshot["frame"];
    /** Link back to the frame in Figma, when known. */
    link?: string;
  };
  viewport: { width: number; height: number };
  startedAt: string;
  durationMs: number;
  summary: Summary;
  issues: Issue[];
  matches: MatchSummary[];
  unmatched: Array<{ id: string; name: string; type: string; box: Rect }>;
  visual?: { diffPercent: number; diffPixels: number; width: number; height: number };
  /** Notes for the reader, such as a truncated capture. */
  notes: string[];
  images?: CheckImages;
}

export interface RunReport {
  tool: { name: "pixelcheck"; version: string };
  generatedAt: string;
  checks: CheckReport[];
  totals: { checks: number; failed: number; errors: number; warnings: number; infos: number };
  /** Severity at which a check counts as failed. */
  failOn: Severity | "never";
}
