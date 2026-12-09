// Programmatic API example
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
    // Progress callback
    onCheck: (check, i, total) => console.error(`${i + 1}/${total} ${check.name}: score ${check.summary.score}`),
  },
);

writeReports(run, "pixelcheck-report", ["html", "json"]);
process.stdout.write(toConsole(run, { color: process.stdout.isTTY }));

// Custom failure rule
const colourErrors = run.checks.flatMap((c) => c.issues).filter((i) => i.kind === "color" && i.severity === "error");
process.exitCode = colourErrors.length > 0 ? 1 : 0;
