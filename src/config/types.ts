import type { IssueKind, Severity } from "../types.js";

/** A difference above `warn` is a warning, above `error` an error. */
export interface Tolerance {
  warn: number;
  error: number;
}

export interface Tolerances {
  /** ΔE2000 between colors. */
  color: Tolerance;
  /** px offset of an element from its design position. */
  position: Tolerance;
  /** px difference in width or height. */
  size: Tolerance;
  fontSize: Tolerance;
  lineHeight: Tolerance;
  letterSpacing: Tolerance;
  /** px difference in the gap between siblings or auto-layout spacing. */
  spacing: Tolerance;
  padding: Tolerance;
  radius: Tolerance;
}

export interface Viewport {
  width: number;
  height: number;
}

export type ReportFormat = "html" | "json" | "markdown" | "junit";

export interface CheckConfig {
  /** Name used in reports and file names. */
  name: string;
  /** Live page to check. */
  url: string;
  /** Figma frame URL (must include node-id). */
  figma?: string;
  /** Path to a design snapshot made with `pixelcheck snapshot`, used instead of the Figma API. */
  design?: string;
  /**
   * CSS selector of the element that matches the Figma frame, when the frame is one
   * section of the page (a header, a card, a pricing table). Defaults to the whole page.
   */
  root?: string;
  /** Defaults to the Figma frame width and 900px height. */
  viewport?: Viewport;
  /** CSS selectors hidden before capture (cookie banners, chat widgets). */
  hide?: string[];
  /** CSS selectors whose elements are never compared. */
  ignore?: string[];
  /** Figma layer names (glob with *) that are never compared. */
  ignoreLayers?: string[];
  /** Map of Figma layer name to CSS selector, for pairs the matcher cannot guess. */
  selectors?: Record<string, string>;
  /** Wait for this selector before capturing. */
  waitFor?: string;
  /** Extra wait in ms after load, for animations. */
  delay?: number;
}

export interface VisualConfig {
  enabled: boolean;
  /** pixelmatch threshold, 0-1. Lower is stricter. */
  threshold: number;
  /** Percentage of differing pixels above which a visual issue is raised. */
  maxDiffPercent: number;
}

export interface PixelCheckConfig {
  outDir: string;
  formats: ReportFormat[];
  /** Exit with code 1 when an issue at or above this severity is found. */
  failOn: Severity | "never";
  tolerances: Tolerances;
  /** Issue kinds to skip entirely. */
  disabledRules: IssueKind[];
  visual: VisualConfig;
  /** Cache Figma responses on disk for this many minutes (0 disables). */
  cacheMinutes: number;
  checks: CheckConfig[];
}

/** What a user may write in pixelcheck.config.json: everything optional except checks. */
export type UserConfig = Partial<Omit<PixelCheckConfig, "tolerances" | "visual" | "checks">> & {
  tolerances?: Partial<Record<keyof Tolerances, Partial<Tolerance>>>;
  visual?: Partial<VisualConfig>;
  checks?: CheckConfig[];
};
