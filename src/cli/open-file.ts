import { spawn } from "node:child_process";

/**
 * Open a file with the program the system uses for it (the browser for report.html). Runs in the
 * background and never fails the run: if nothing can open it, the report path is still printed.
 */
export function openFile(path: string, platform: NodeJS.Platform = process.platform): void {
  const [command, args] =
    platform === "darwin" ? ["open", [path]] : platform === "win32" ? ["cmd", ["/c", "start", '""', `"${path}"`]] : ["xdg-open", [path]];
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore", windowsVerbatimArguments: platform === "win32" });
    child.on("error", () => {});
    child.unref();
  } catch {
    // No opener on this machine
  }
}
