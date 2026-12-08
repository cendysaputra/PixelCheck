import { describe, expect, it } from "vitest";
import { createLogger } from "../../src/util/logger.js";

describe("createLogger", () => {
  it("drops messages below the level and prefixes non-info lines", () => {
    const lines: string[] = [];
    const log = createLogger({ level: "warn", write: (l) => lines.push(l) });
    log.debug("d");
    log.info("i");
    log.warn("w");
    log.error("e");
    expect(lines).toEqual(["[warn] w", "[error] e"]);
  });

  it("prints info without a prefix", () => {
    const lines: string[] = [];
    const log = createLogger({ write: (l) => lines.push(l) });
    log.info("hello");
    expect(lines).toEqual(["hello"]);
  });

  it("can change level after creation", () => {
    const lines: string[] = [];
    const log = createLogger({ level: "silent", write: (l) => lines.push(l) });
    log.error("hidden");
    log.level = "debug";
    log.debug("shown");
    expect(lines).toEqual(["[debug] shown"]);
  });
});
