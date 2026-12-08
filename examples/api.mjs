// Use PixelCheck from a script instead of the CLI.
// Run with: FIGMA_TOKEN=figd_... HOME_FRAME="<frame link>" node examples/api.mjs
import { compare, toConsole, writeReports } from "pixelcheck";

const run = await compare(
  {
    failOn: "error",
    checks: [
      {
        name: "home",
        url: process.env.SITE_URL ?? "http://localhost:3000",
        figma: process.env.HOME_FRAME,
        hide: ["#cookie-banner"],
      },
    ],
  },
  {
    token: process.env.FIGMA_TOKEN,
    // Called after each page, handy for progress output in long runs.
    onCheck: (check, i, total) => console.error(`${i + 1}/${total} ${check.name}: score ${check.summary.score}`),
  },
);

writeReports(run, "pixelcheck-report", ["html", "json"]);
process.stdout.write(toConsole(run, { color: process.stdout.isTTY }));

// Your own rule on top: fail only on colour errors.
const colourErrors = run.checks.flatMap((c) => c.issues).filter((i) => i.kind === "color" && i.severity === "error");
process.exitCode = colourErrors.length > 0 ? 1 : 0;
