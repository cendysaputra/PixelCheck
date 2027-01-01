import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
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
    if (!this.fresh(path)) return undefined;
    try {
      return readFileSync(path);
    } catch {
      // Removed by a parallel run's cleanup between the check and the read: fetch it again
      return undefined;
    }
  }

  setBuffer(key: string, value: Buffer): void {
    if (!this.enabled) return;
    this.write(this.pathFor(key, "bin"), value);
  }

  /**
   * Delete entries nobody can use any more: older than the TTL and at least a day old (so a run with a
   * longer cacheMinutes keeps its files), and temp files left by a run that was killed mid-write.
   * Returns how many files were removed.
   */
  prune(): number {
    if (!this.enabled) return 0;
    const maxAge = Math.max(this.ttlMinutes * 60_000, 24 * 60 * 60_000);
    let names: string[];
    try {
      names = readdirSync(this.dir);
    } catch {
      return 0;
    }
    let removed = 0;
    for (const name of names) {
      // Only our own files: 32 hex characters, then .json, .bin or a temp suffix
      if (!/^[0-9a-f]{32}\.(json|bin)(\..+\.tmp)?$/.test(name)) continue;
      const path = join(this.dir, name);
      try {
        const age = this.now() - statSync(path).mtimeMs;
        if (age > (name.endsWith(".tmp") ? 60 * 60_000 : maxAge)) {
          rmSync(path, { force: true });
          removed++;
        }
      } catch {
        // Gone already or unreadable; leave it
      }
    }
    return removed;
  }

  /** The cache's own files: entries and stray temp files, never anything else in the folder */
  private ownFiles(): string[] {
    try {
      return readdirSync(this.dir).filter((name) => /^[0-9a-f]{32}\.(json|bin)(\..+\.tmp)?$/.test(name));
    } catch {
      return [];
    }
  }

  /** How many entries the folder holds and their size in bytes */
  stats(): { files: number; bytes: number } {
    let bytes = 0;
    const files = this.ownFiles();
    for (const name of files) {
      try {
        bytes += statSync(join(this.dir, name)).size;
      } catch {
        // Removed meanwhile
      }
    }
    return { files: files.length, bytes };
  }

  /** Delete every entry, whatever its age; returns how many files went */
  clear(): number {
    let removed = 0;
    for (const name of this.ownFiles()) {
      try {
        rmSync(join(this.dir, name), { force: true });
        removed++;
      } catch {
        // Leave what cannot be removed
      }
    }
    return removed;
  }

  /** A .gitignore inside the folder keeps cached Figma responses out of commits, wherever the folder is */
  private ignoreInGit(): void {
    const path = join(this.dir, ".gitignore");
    if (!existsSync(path)) writeFileSync(path, "# Figma responses cached by pixelcheck\n*\n");
  }

  /** Write via temp file so readers never see half a file; a failed write only skips caching */
  private write(path: string, data: string | Buffer): void {
    const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      mkdirSync(this.dir, { recursive: true });
      this.ignoreInGit();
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
