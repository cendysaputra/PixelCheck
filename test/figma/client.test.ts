import { describe, expect, it } from "vitest";
import { FigmaClient, type FetchLike } from "../../src/figma/client.js";

interface Reply {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

function fakeFetch(replies: Reply[]) {
  const calls: Array<{ url: string; headers?: Record<string, string> }> = [];
  const fn: FetchLike = async (url, init) => {
    calls.push({ url, headers: init?.headers });
    const r = replies.shift() ?? { status: 500 };
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      headers: { get: (n: string) => r.headers?.[n.toLowerCase()] ?? null },
      json: async () => r.body,
      text: async () => (typeof r.body === "string" ? r.body : JSON.stringify(r.body ?? "")),
      arrayBuffer: async () => new TextEncoder().encode(String(r.body ?? "")).buffer as ArrayBuffer,
    };
  };
  return { fn, calls };
}

const noSleep = async () => {};

describe("FigmaClient", () => {
  it("requires a token", () => {
    expect(() => new FigmaClient({ token: "" })).toThrow(/No Figma token/);
  });

  it("requests nodes with the token header", async () => {
    const { fn, calls } = fakeFetch([{ status: 200, body: { nodes: {} } }]);
    const client = new FigmaClient({ token: "t0k", fetch: fn, sleep: noSleep });
    await client.getNodes("KEY", ["1:2", "3:4"], 2);
    expect(calls[0]?.url).toBe("https://api.figma.com/v1/files/KEY/nodes?ids=1%3A2%2C3%3A4&geometry=paths&depth=2");
    expect(calls[0]?.headers?.["X-Figma-Token"]).toBe("t0k");
  });

  it("returns image urls and raises Figma render errors", async () => {
    const ok = fakeFetch([{ status: 200, body: { err: null, images: { "1:2": "https://s3/x.png" } } }]);
    const client = new FigmaClient({ token: "t", fetch: ok.fn, sleep: noSleep });
    expect(await client.getImageUrls("KEY", ["1:2"], { scale: 2 })).toEqual({ "1:2": "https://s3/x.png" });
    expect(ok.calls[0]?.url).toContain("scale=2");

    const bad = fakeFetch([{ status: 200, body: { err: "boom", images: {} } }]);
    const client2 = new FigmaClient({ token: "t", fetch: bad.fn, sleep: noSleep });
    await expect(client2.getImageUrls("KEY", ["1:2"])).rejects.toThrow(/could not render the image: boom/);
  });

  it("retries 429 using Retry-After and 5xx with backoff", async () => {
    const waits: number[] = [];
    const { fn, calls } = fakeFetch([
      { status: 429, headers: { "retry-after": "3" } },
      { status: 502 },
      { status: 200, body: { nodes: {} } },
    ]);
    const client = new FigmaClient({ token: "t", fetch: fn, retryDelayMs: 100, sleep: async (ms) => void waits.push(ms) });
    await client.getNodes("KEY", ["1:2"]);
    expect(calls).toHaveLength(3);
    expect(waits).toEqual([3000, 200]);
  });

  it("gives up after the retry budget", async () => {
    const { fn } = fakeFetch([{ status: 500 }, { status: 500 }]);
    const client = new FigmaClient({ token: "t", fetch: fn, retries: 1, sleep: noSleep });
    await expect(client.getNodes("KEY", ["1:2"])).rejects.toThrow(/Figma API error 500/);
  });

  it("maps 403 and 404 to helpful errors without retrying", async () => {
    const forbidden = fakeFetch([{ status: 403 }]);
    await expect(new FigmaClient({ token: "t", fetch: forbidden.fn }).getNodes("K", ["1:1"])).rejects.toMatchObject({
      status: 403,
      hint: expect.stringContaining("FIGMA_TOKEN"),
    });
    const missing = fakeFetch([{ status: 404 }]);
    await expect(new FigmaClient({ token: "t", fetch: missing.fn }).getNodes("K", ["1:1"])).rejects.toThrow(/not found/);
    expect(missing.calls).toHaveLength(1);
  });

  it("downloads images without the token header", async () => {
    const { fn, calls } = fakeFetch([{ status: 200, body: "PNGDATA" }]);
    const buf = await new FigmaClient({ token: "t", fetch: fn }).download("https://s3/x.png");
    expect(buf.toString()).toBe("PNGDATA");
    expect(calls[0]?.headers?.["X-Figma-Token"]).toBeUndefined();
  });
});
