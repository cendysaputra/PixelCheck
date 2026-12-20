import { FigmaError } from "../errors.js";
import type { FigmaImagesResponse, FigmaNodesResponse } from "./api-types.js";

export type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}>;

export interface FigmaClientOptions {
  token: string;
  baseUrl?: string;
  fetch?: FetchLike;
  /** Retry attempts */
  retries?: number;
  /** Backoff base ms */
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Per-request timeout ms, body included */
  timeoutMs?: number;
  /** Clock for Retry-After dates */
  now?: () => number;
}

export interface ImageOptions {
  scale?: number;
  format?: "png" | "jpg" | "svg";
  /** Render exactly the node's own bounds, without the extra room drop shadows and blurs take (default true) */
  absoluteBounds?: boolean;
}

/** Max Retry-After wait */
const MAX_RETRY_AFTER_MS = 60_000;

/** Default request timeout */
const DEFAULT_TIMEOUT_MS = 60_000;

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class FigmaClient {
  private readonly token: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly retries: number;
  private readonly retryDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly timeoutMs: number;
  private readonly now: () => number;

  constructor(options: FigmaClientOptions) {
    if (!options.token) {
      throw new FigmaError(
        "No Figma token.",
        undefined,
        "Create a personal access token in Figma (Settings > Security) and set FIGMA_TOKEN.",
      );
    }
    // A token copied from a PDF or a chat app can carry curly quotes, a non-breaking space or an
    // ellipsis; fetch would refuse the header with a cryptic TypeError that looks like a network fault
    if (/[^\x21-\x7e]/.test(options.token)) {
      throw new FigmaError(
        "The Figma token holds characters a token cannot have (spaces, quotes or other symbols).",
        undefined,
        "Copy the token again from Figma (Settings > Security) and paste it as plain text.",
      );
    }
    this.token = options.token;
    this.baseUrl = (options.baseUrl ?? "https://api.figma.com").replace(/\/$/, "");
    this.fetchImpl = options.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.retries = options.retries ?? 3;
    this.retryDelayMs = options.retryDelayMs ?? 1000;
    this.sleep = options.sleep ?? defaultSleep;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.now = options.now ?? Date.now;
  }

  /** Fetch file nodes */
  async getNodes(fileKey: string, ids: string[], depth?: number): Promise<FigmaNodesResponse> {
    // No vector paths: unused and large
    const params = new URLSearchParams({ ids: ids.join(",") });
    if (depth !== undefined) params.set("depth", String(depth));
    return (await this.getJson(`/v1/files/${encodeURIComponent(fileKey)}/nodes?${params}`)) as FigmaNodesResponse;
  }

  /** The account the token belongs to; a cheap way to test a token */
  async getMe(): Promise<{ handle: string; email?: string }> {
    return (await this.getJson("/v1/me")) as { handle: string; email?: string };
  }

  /** Fetch render URLs */
  async getImageUrls(fileKey: string, ids: string[], options: ImageOptions = {}): Promise<Record<string, string | null>> {
    const params = new URLSearchParams({
      ids: ids.join(","),
      format: options.format ?? "png",
      scale: String(options.scale ?? 1),
    });
    if (options.absoluteBounds ?? true) params.set("use_absolute_bounds", "true");
    const res = (await this.getJson(`/v1/images/${encodeURIComponent(fileKey)}?${params}`)) as FigmaImagesResponse;
    if (res.err) throw new FigmaError(`Figma could not render the image: ${res.err}`);
    return res.images;
  }

  /** Download rendered image */
  async download(url: string): Promise<Buffer> {
    const res = await this.request(url, {});
    try {
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      throw networkError(err, "downloading the rendered image");
    }
  }

  private async getJson(path: string): Promise<unknown> {
    const res = await this.request(this.baseUrl + path, { "X-Figma-Token": this.token });
    try {
      return await res.json();
    } catch (err) {
      if (err instanceof SyntaxError) {
        throw new FigmaError("Figma sent a response that is not valid JSON.", res.status, "Try again; if it keeps happening, check proxy settings.");
      }
      throw networkError(err, "reading Figma's response");
    }
  }

  private async request(url: string, headers: Record<string, string>) {
    let attempt = 0;
    for (;;) {
      let res: Awaited<ReturnType<FetchLike>>;
      try {
        res = await this.fetchImpl(url, { headers, signal: AbortSignal.timeout(this.timeoutMs) });
      } catch (err) {
        // Retry network failure
        if (attempt < this.retries) {
          await this.sleep(this.retryDelayMs * 2 ** attempt);
          attempt++;
          continue;
        }
        throw networkError(err, "reaching Figma", this.timeoutMs);
      }
      if (res.ok) return res;
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < this.retries) {
        const retryAfterMs = parseRetryAfter(res.headers.get("retry-after"), this.now());
        if (retryAfterMs !== undefined && retryAfterMs > MAX_RETRY_AFTER_MS) {
          throw new FigmaError(
            `Figma rate limit reached (${res.status}); it asks to wait ${Math.ceil(retryAfterMs / 60_000)} minutes.`,
            res.status,
            "Try again later, enable the cache (cacheMinutes), or use a design snapshot.",
          );
        }
        const wait = retryAfterMs !== undefined && retryAfterMs > 0 ? retryAfterMs : this.retryDelayMs * 2 ** attempt;
        attempt++;
        await this.sleep(wait);
        continue;
      }
      throw await toFigmaError(res.status, res);
    }
  }
}

/** Retry-After in ms: either seconds ("120") or an HTTP date ("Wed, 21 Oct 2026 07:28:00 GMT") */
export function parseRetryAfter(value: string | null, now: number): number | undefined {
  if (value === null || !value.trim()) return undefined;
  const v = value.trim();
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v) * 1000;
  const at = Date.parse(v);
  return Number.isFinite(at) ? Math.max(0, at - now) : undefined;
}

function isTimeout(err: unknown): boolean {
  const name = (err as { name?: string })?.name;
  return name === "TimeoutError" || name === "AbortError";
}

function networkError(err: unknown, doing: string, timeoutMs?: number): FigmaError {
  if (isTimeout(err)) {
    return new FigmaError(
      `Figma did not answer in time while ${doing}${timeoutMs ? ` (${Math.round(timeoutMs / 1000)}s)` : ""}.`,
      undefined,
      "Try again, render a smaller node, or use a design snapshot.",
    );
  }
  const cause = (err as { cause?: { message?: string } })?.cause?.message;
  return new FigmaError(
    `Could not reach Figma: ${cause ?? (err as Error)?.message ?? String(err)}`,
    undefined,
    "Check your internet connection or proxy settings.",
  );
}

/** Figma's own reason from an error body like {"status":403,"err":"Invalid token"}, or the start of a text body */
export function figmaReason(body: string): string {
  const text = body.trim();
  if (!text) return "";
  try {
    const parsed = JSON.parse(text) as { err?: unknown; message?: unknown };
    const reason = typeof parsed.err === "string" ? parsed.err : typeof parsed.message === "string" ? parsed.message : "";
    return reason.replace(/\s+/g, " ").slice(0, 160);
  } catch {
    // An HTML error page says nothing useful
    return /^</.test(text) ? "" : text.replace(/\s+/g, " ").slice(0, 160);
  }
}

async function toFigmaError(status: number, res: { text(): Promise<string> }): Promise<FigmaError> {
  let detail = "";
  try {
    detail = figmaReason(await res.text());
  } catch {
    // Ignore unreadable body
  }
  const says = detail ? ` Figma says: ${detail}.`.replace(/\.\.$/, ".") : "";
  switch (status) {
    case 400:
      return new FigmaError(`Figma rejected the request (400).${says}`, status, "Check that the node-id in the link exists.");
    case 401:
      return new FigmaError("Figma did not accept the token (401).", status, "The token may be expired or revoked; create a new one and update FIGMA_TOKEN.");
    case 403:
      return new FigmaError(`Figma refused the token (403).${says}`, status, "Check FIGMA_TOKEN, that it has the file_content:read scope, and that its account can open this file.");
    case 404:
      return new FigmaError(`Figma file not found (404).${says}`, status, "Check the file key in the link and your access to it.");
    case 429:
      return new FigmaError("Figma rate limit reached (429).", status, "Wait a minute or enable the cache (cacheMinutes).");
    default:
      return new FigmaError(`Figma API error ${status}.${says}`, status);
  }
}
