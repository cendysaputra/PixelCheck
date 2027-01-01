// Check what `npm publish` would ship: the built CLI and API, the schema and docs, and nothing else.
// Run after `npm run build`.
import { execFileSync } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const out = execFileSync(npm, ["pack", "--dry-run", "--json", "--ignore-scripts"], { encoding: "utf8", shell: process.platform === "win32" });
const files = JSON.parse(out)[0].files.map((f) => f.path.replace(/\\/g, "/"));

const required = ["dist/cli/bin.js", "dist/index.js", "dist/index.d.ts", "pixelcheck.schema.json", "report.schema.json", "README.md", "LICENSE", "package.json"];
const problems = [];
for (const file of required) if (!files.includes(file)) problems.push(`missing ${file}`);
for (const file of files) {
  const allowed = file.startsWith("dist/") || required.includes(file);
  if (!allowed) problems.push(`unexpected ${file}`);
  if (/(^|\/)(test|fixtures)\//.test(file) || /\.test\.(js|d\.ts)$/.test(file)) problems.push(`test file ${file}`);
}

if (problems.length > 0) {
  console.error(`Package contents are wrong:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`Package contents OK (${files.length} files).`);
