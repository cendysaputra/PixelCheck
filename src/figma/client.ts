import { FigmaError } from "../errors.js";
import type { FigmaImagesResponse, FigmaNodesResponse } from "./api-types.js";

export type FetchLike = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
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
}

export interface ImageOptions {
  scale?: number;
  format?: "png" | "jpg" | "svg";
}

/** Max Retry-After wait */
const MAX_RETRY_AFTER_MS = 60_000;

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class FigmaClient {
  private readonly token: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly retries: number;
  private readonly retryDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: FigmaClientOptions) {
    if (!options.token) {
      throw new FigmaError(
        "No Figma token.",
        undefined,
        "Create a personal access token in Figma (Settings > Security) and set FIGMA_TOKEN.",
      );
    }
    this.token = options.token;
    this.baseUrl = (options.baseUrl ?? "https://api.figma.com").replace(/\/$/, "");
    this.fetchImpl = options.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.retries = options.retries ?? 3;
    this.retryDelayMs = options.retryDelayMs ?? 1000;
    this.sleep = options.sleep ?? defaultSleep;
  }

  /** Fetch file nodes */
  async getNodes(fileKey: string, ids: string[], depth?: number): Promise<FigmaNodesResponse> {
    const params = new URLSearchParams({ ids: ids.join(","), geometry: "paths" });
    if (depth !== undefined) params.set("depth", String(depth));
    return (await this.getJson(`/v1/files/${fileKey}/nodes?${params}`)) as FigmaNodesResponse;
  }

  /** Fetch render URLs */
  async getImageUrls(fileKey: string, ids: string[], options: ImageOptions = {}): Promise<Record<string, string | null>> {
    const params = new URLSearchParams({
      ids: ids.join(","),
      format: options.format ?? "png",
      scale: String(options.scale ?? 1),
    });
    const res = (await this.getJson(`/v1/images/${fileKey}?${params}`)) as FigmaImagesResponse;
    if (res.err) throw new FigmaError(`Figma could not render the image: ${res.err}`);
    return res.images;
  }

  /** Download rendered image */
  async download(url: string): Promise<Buffer> {
    const res = await this.request(url, {});
    return Buffer.from(await res.arrayBuffer());
  }

  private async getJson(path: string): Promise<unknown> {
    const res = await this.request(this.baseUrl + path, { "X-Figma-Token": this.token });
    return res.json();
  }

  private async request(url: string, headers: Record<string, string>) {
    let attempt = 0;
    for (;;) {
      let res: Awaited<ReturnType<FetchLike>>;
      try {
        res = await this.fetchImpl(url, { headers });
      } catch (err) {
        // Retry network failure
        if (attempt < this.retries) {
          await this.sleep(this.retryDelayMs * 2 ** attempt);
          attempt++;
          continue;
        }
        const cause = (err as { cause?: { message?: string } })?.cause?.message;
        throw new FigmaError(
          `Could not reach Figma: ${cause ?? (err as Error)?.message ?? String(err)}`,
          undefined,
          "Check your internet connection or proxy settings.",
        );
      }
      if (res.ok) return res;
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < this.retries) {
        const retryAfter = Number(res.headers.get("retry-after"));
        if (Number.isFinite(retryAfter) && retryAfter * 1000 > MAX_RETRY_AFTER_MS) {
          throw new FigmaError(
            `Figma rate limit reached (${res.status}); it asks to wait ${Math.ceil(retryAfter / 60)} minutes.`,
            res.status,
            "Try again later, enable the cache (cacheMinutes), or use a design snapshot.",
          );
        }
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : this.retryDelayMs * 2 ** attempt;
        attempt++;
        await this.sleep(wait);
        continue;
      }
      throw await toFigmaError(res.status, res);
    }
  }
}

async function toFigmaError(status: number, res: { text(): Promise<string> }): Promise<FigmaError> {
  let detail = "";
  try {
    detail = (await res.text()).slice(0, 200);
  } catch {
    // Ignore unreadable body
  }
  switch (status) {
    case 400:
      return new FigmaError(`Figma rejected the request (400). ${detail}`, status, "Check that the node-id in the link exists.");
    case 403:
      return new FigmaError("Figma refused the token (403).", status, "Check FIGMA_TOKEN and that it can read this file.");
    case 404:
      return new FigmaError("Figma file not found (404).", status, "Check the file key in the link and your access to it.");
    case 429:
      return new FigmaError("Figma rate limit reached (429).", status, "Wait a minute or enable the cache (cacheMinutes).");
    default:
      return new FigmaError(`Figma API error ${status}. ${detail}`.trim(), status);
  }
}
