import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Figma disk cache */
export class DiskCache {
  constructor(
    private readonly dir: string,
    private readonly ttlMinutes: number,
    private readonly now: () => number = Date.now,
  ) {}

  get enabled(): boolean {
    return this.ttlMinutes > 0;
  }

  private pathFor(key: string, ext: string): string {
    const hash = createHash("sha256").update(key).digest("hex").slice(0, 32);
    return join(this.dir, `${hash}.${ext}`);
  }

  private fresh(path: string): boolean {
    try {
      const age = this.now() - statSync(path).mtimeMs;
      return age <= this.ttlMinutes * 60_000;
    } catch {
      return false;
    }
  }

  getJson<T>(key: string): T | undefined {
    if (!this.enabled) return undefined;
    const path = this.pathFor(key, "json");
    if (!this.fresh(path)) return undefined;
    try {
      return JSON.parse(readFileSync(path, "utf8")) as T;
    } catch {
      return undefined;
    }
  }

  setJson(key: string, value: unknown): void {
    if (!this.enabled) return;
    this.write(this.pathFor(key, "json"), JSON.stringify(value));
  }

  getBuffer(key: string): Buffer | undefined {
    if (!this.enabled) return undefined;
    const path = this.pathFor(key, "bin");
    return this.fresh(path) ? readFileSync(path) : undefined;
  }

  setBuffer(key: string, value: Buffer): void {
    if (!this.enabled) return;
    this.write(this.pathFor(key, "bin"), value);
  }

  /** Write via temp file so readers never see half a file; a failed write only skips caching */
  private write(path: string, data: string | Buffer): void {
    const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(tmp, data);
      renameSync(tmp, path);
    } catch {
      try {
        rmSync(tmp, { force: true });
      } catch {
        // Nothing to clean up
      }
    }
  }
}
