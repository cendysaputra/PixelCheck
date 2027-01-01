import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { withEnvFile } from "../../config/env-file.js";
import { findConfigFile, loadConfigFile } from "../../config/load.js";
import { mergeConfig } from "../../config/merge.js";
import { findConfigProblems } from "../../config/validate.js";
import { PixelCheckError } from "../../errors.js";
import { FigmaClient } from "../../figma/client.js";
import { pixelcheckVersion } from "../../run/version.js";
import { parseFlags } from "../args.js";
import { DOCTOR_HELP } from "../help.js";
import { type CliIO, EXIT } from "../io.js";
import { resolveToken } from "../token.js";

export const DOCTOR_OPTIONS = {
  help: { type: "boolean", short: "h" },
  offline: { type: "boolean" },
  config: { type: "string", short: "c" },
  "env-file": { type: "string" },
} as const;

export interface DoctorDeps {
  /** Path of the Chromium Playwright would start, or an error */
  chromiumPath?: () => Promise<string>;
  /** Start the browser once and close it; throws what the start threw */
  startBrowser?: () => Promise<void>;
  /** Path of Playwright's Firefox or WebKit build */
  enginePath?: (name: "firefox" | "webkit") => Promise<string>;
  /** Account of a Figma token */
  figmaMe?: (token: string) => Promise<{ handle: string }>;
  nodeVersion?: string;
}

type Status = "ok" | "warn" | "fail";

/** Check the setup: Node, the browser, the Figma token and the config file */
export async function doctorCommand(args: string[], io: CliIO, deps: DoctorDeps = {}): Promise<number> {
  const { values } = parseFlags(args, DOCTOR_OPTIONS);
  if (values.help) {
    io.stdout(DOCTOR_HELP);
    return EXIT.ok;
  }
  if (values["env-file"]) io = { ...io, env: withEnvFile(resolve(io.cwd, values["env-file"]), io.env) };
  const results: Array<[Status, string]> = [];

  // Version and platform first: the lines to paste into a bug report
  results.push(["ok", `pixelcheck ${pixelcheckVersion()} on ${process.platform}-${process.arch}`]);
  const node = deps.nodeVersion ?? process.versions.node;
  const [major = 0, minor = 0] = node.split(".").map(Number);
  const supported = major > 22 || (major === 22 && minor >= 12);
  results.push(supported ? ["ok", `Node ${node}`] : ["fail", `Node ${node} is too old; PixelCheck needs Node 22.12 or newer.`]);

  try {
    const path = await (deps.chromiumPath ?? (() => defaultChromiumPath(io.env)))();
    if (!existsSync(path)) {
      results.push(["fail", `Chromium is not installed (looked for ${path}). Run: npx playwright install chromium`]);
    } else {
      // The file can be there and still not start, most often on Linux without the system libraries it needs
      try {
        await (deps.startBrowser ?? defaultStartBrowser)();
        results.push(["ok", `Chromium at ${path} starts`]);
      } catch (err) {
        // Playwright's first line is often only "browserType.launch:"; the cause is on a later one
        const lines = (err as Error).message.split("\n").map((l) => l.replace(/[║╔╗╚╝═]/g, "").trim()).filter(Boolean);
        const first = lines.find((l) => /missing|error|cannot|not found|denied/i.test(l)) ?? lines[0] ?? String(err);
        results.push([
          "fail",
          `Chromium at ${path} did not start: ${first.trim()}` +
            (process.platform === "linux" ? ". Install its system libraries: npx playwright install-deps chromium" : ""),
        ]);
      }
    }
  } catch (err) {
    results.push(["fail", `Playwright is not usable: ${(err as Error).message.split("\n")[0]}. Run: npm install playwright`]);
  }

  const token = await resolveToken({}, io);
  if (!token) {
    results.push(["warn", "FIGMA_TOKEN is not set. Checks with a figma link need it; checks with a design snapshot do not."]);
  } else if (values.offline) {
    results.push(["ok", "FIGMA_TOKEN is set (not tested with --offline)"]);
  } else {
    try {
      const me = await (deps.figmaMe ?? ((t: string) => new FigmaClient({ token: t, retries: 0 }).getMe()))(token);
      results.push(["ok", `FIGMA_TOKEN works (Figma account ${me.handle})`]);
    } catch (err) {
      results.push(["fail", `FIGMA_TOKEN did not work: ${(err as Error).message}`]);
    }
  }

  const file = values.config ? resolve(io.cwd, values.config) : findConfigFile(io.cwd);
  if (file && !existsSync(file)) {
    results.push(["fail", `${file} does not exist.`]);
  } else if (!file) {
    results.push(["warn", "No pixelcheck.config.json here. Run pixelcheck init, or pass --url and --figma to compare."]);
  } else {
    try {
      const config = mergeConfig(loadConfigFile(file, io.env));
      const problems = findConfigProblems(config);
      results.push(
        problems.length === 0
          ? ["ok", `${file} is valid (${config.checks.length} check${config.checks.length === 1 ? "" : "s"})`]
          : ["fail", `${file} has problems:\n      ${problems.join("\n      ")}`],
      );
      // Checks in Firefox or WebKit need that engine downloaded too
      for (const engine of ["firefox", "webkit"] as const) {
        const users = config.checks.filter((c) => c.browser === engine).map((c) => c.name);
        if (users.length === 0) continue;
        const label = engine === "webkit" ? "WebKit" : "Firefox";
        try {
          const path = await (deps.enginePath ?? defaultEnginePath)(engine);
          results.push(existsSync(path) ? ["ok", `${label} at ${path} (for ${users.join(", ")})`] : ["fail", `${label} is not installed, and ${users.join(", ")} use it. Run: npx playwright install ${engine}`]);
        } catch (err) {
          results.push(["fail", `${label} is not usable: ${(err as Error).message.split("\n")[0]}`]);
        }
      }
    } catch (err) {
      results.push(["fail", err instanceof PixelCheckError ? err.message : String(err)]);
    }
  }

  const mark: Record<Status, string> = { ok: "✔", warn: "!", fail: "✖" };
  io.stdout(results.map(([status, text]) => `${mark[status]} ${text}`).join("\n") + "\n");
  return results.some(([status]) => status === "fail") ? EXIT.error : EXIT.ok;
}

async function defaultStartBrowser(): Promise<void> {
  const { launchBrowser } = await import("../../capture/browser.js");
  const browser = await launchBrowser();
  await browser.close();
}

async function defaultEnginePath(name: "firefox" | "webkit"): Promise<string> {
  const playwright = await import("playwright");
  return playwright[name].executablePath();
}

async function defaultChromiumPath(env: NodeJS.ProcessEnv): Promise<string> {
  if (env.PIXELCHECK_CHROMIUM) return env.PIXELCHECK_CHROMIUM;
  const { chromium } = await import("playwright");
  return chromium.executablePath();
}
