import type { Summary } from "../compare/summary.js";
import type { BaselineCheck, BaselineSummary } from "./baseline.js";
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
  /** Figma frame render */
  design?: Buffer;
  /** Page screenshot */
  page: Buffer;
  /** Diff heatmap */
  diff?: Buffer;
  /** Half-half overlay */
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
    /** Figma frame link */
    link?: string;
  };
  viewport: { width: number; height: number };
  /** Browser engine, when not Chromium */
  browser?: "firefox" | "webkit";
  startedAt: string;
  durationMs: number;
  summary: Summary;
  issues: Issue[];
  matches: MatchSummary[];
  unmatched: Array<{ id: string; name: string; type: string; box: Rect }>;
  visual?: { diffPercent: number; diffPixels: number; width: number; height: number };
  /** Reader notes */
  notes: string[];
  images?: CheckImages;
  /** Set when the check could not run (page or design failed to load) */
  error?: { message: string; hint?: string };
  /** Set when compared with a baseline report */
  baseline?: BaselineCheck;
  /** The check's own failOn, when it has one; otherwise the run's applies */
  failOn?: Severity | "never";
}

export interface RunReport {
  tool: { name: "pixelcheck"; version: string };
  generatedAt: string;
  checks: CheckReport[];
  totals: { checks: number; failed: number; errors: number; warnings: number; infos: number; notRun: number };
  /** Failing severity level */
  failOn: Severity | "never";
  /** Wall-clock time of the whole run in ms (set by runAll) */
  durationMs?: number;
  /** Set when the run was stopped early; checks holds only the ones that finished */
  stopped?: { planned: number };
  /** Set when compared with a baseline report */
  baseline?: BaselineSummary;
}
