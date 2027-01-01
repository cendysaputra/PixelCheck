import type { AcceptedIssue } from "../compare/accept.js";
import type { IssueKind, Severity } from "../types.js";

/** Warn/error thresholds */
export interface Tolerance {
  warn: number;
  error: number;
}

export interface Tolerances {
  /** Colour ΔE2000 */
  color: Tolerance;
  /** Position offset px */
  position: Tolerance;
  /** Size difference px */
  size: Tolerance;
  fontSize: Tolerance;
  lineHeight: Tolerance;
  letterSpacing: Tolerance;
  /** Spacing difference px */
  spacing: Tolerance;
  padding: Tolerance;
  radius: Tolerance;
}

export interface Viewport {
  width: number;
  height: number;
}

export type ReportFormat = "html" | "json" | "markdown" | "junit" | "csv" | "css";

export interface CheckConfig {
  /** Check name */
  name: string;
  /** Page URL */
  url: string;
  /** Figma frame URL */
  figma?: string;
  /** Design snapshot path */
  design?: string;
  /** Frame root selector */
  root?: string;
  /** Browser viewport */
  viewport?: Viewport;
  /** Hidden selectors */
  hide?: string[];
  /** Selectors taken out of the layout */
  remove?: string[];
  /** Ready-made hide lists: "wordpress", "cookie-banners", "chat-widgets" */
  hidePresets?: string[];
  /** Ignored selectors */
  ignore?: string[];
  /** Ignored layer globs */
  ignoreLayers?: string[];
  /** Text layer globs whose words change on the page */
  dynamicText?: string[];
  /** Layer selector map */
  selectors?: Record<string, string>;
  /** Selectors clicked before capture */
  click?: string[];
  /** Wait for selector */
  waitFor?: string;
  /** Extra wait ms */
  delay?: number;
  /** Page load timeout ms */
  timeout?: number;
  /** Extra HTTP headers for the page */
  headers?: Record<string, string>;
  /** HTTP basic auth */
  auth?: { username: string; password: string };
  /** Playwright storage state file */
  storageState?: string;
  /** prefers-color-scheme for the page */
  colorScheme?: "light" | "dark";
  /** Browser locale, e.g. id-ID */
  locale?: string;
  /** Time zone the page sees, e.g. Asia/Jakarta, so dates and "today" match the design */
  timezone?: string;
  /** Requests not made, by URL with *: analytics, chat scripts, ads */
  block?: string[];
  /** Cookies set for the page's site before it loads, e.g. a consent cookie that keeps a banner away */
  cookies?: Record<string, string>;
  /** Open as a phone: mobile user agent, touch, meta viewport */
  mobile?: boolean;
  /** Browser engine: "chromium" (default, as Chrome and Edge), "firefox" or "webkit" (as Safari) */
  browser?: "chromium" | "firefox" | "webkit";
  /** Issue kinds skipped on this check, added to the top-level list */
  disabledRules?: IssueKind[];
  /** Tolerances for this check, on top of the top-level ones */
  tolerances?: Partial<Record<keyof Tolerances, Partial<Tolerance>>>;
  /** Differences kept on purpose: matching issues become info */
  accept?: AcceptedIssue[];
  /** failOn for this check only, e.g. "never" for a page that is still being built */
  failOn?: Severity | "never";
  /**
   * The same page in other sizes or states, each becoming a check named "<name>-<variant name>"
   * with the variant's options laid over this check's (usually its own viewport and frame)
   */
  variants?: CheckVariant[];
}

/** One variant of a check: a name and the options that differ */
export type CheckVariant = Partial<Omit<CheckConfig, "name" | "variants">> & { name: string };

export interface VisualConfig {
  enabled: boolean;
  /** Pixelmatch threshold */
  threshold: number;
  /** Max diff percentage */
  maxDiffPercent: number;
}

export interface PixelCheckConfig {
  outDir: string;
  formats: ReportFormat[];
  /** Failing severity level */
  failOn: Severity | "never";
  tolerances: Tolerances;
  /** Disabled issue kinds */
  disabledRules: IssueKind[];
  /** Severity per issue kind, replacing the rule's own */
  severity: Partial<Record<IssueKind, Severity>>;
  visual: VisualConfig;
  /** Figma cache minutes */
  cacheMinutes: number;
  /** Checks run at the same time */
  concurrency: number;
  /** Extra tries when a page fails to load (timeout, network error, HTTP 5xx) */
  retries: number;
  checks: CheckConfig[];
}

/** Options every check starts with */
export type CheckDefaults = Partial<Omit<CheckConfig, "name" | "url" | "figma" | "design" | "variants">>;

/** User config shape */
export type UserConfig = Partial<Omit<PixelCheckConfig, "tolerances" | "visual" | "checks" | "severity">> & {
  severity?: Partial<Record<IssueKind, Severity>>;
  tolerances?: Partial<Record<keyof Tolerances, Partial<Tolerance>>>;
  visual?: Partial<VisualConfig>;
  /** Base config file to start from */
  extends?: string;
  defaults?: CheckDefaults;
  checks?: CheckConfig[];
};
