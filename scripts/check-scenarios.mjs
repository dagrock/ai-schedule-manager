// Fails when any Gherkin scenario in specs/ has no test.
// Run it with: npm run check:scenarios
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { checkCoverage, findTestedIds, parseBacklog, parseFeature } from "./scenarios.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const specsDir = join(root, "specs");
const backlogFile = join(specsDir, "untested-backlog.txt");
// scripts/ is left out: its own tests contain example IDs.
const TEST_DIRS = ["src", "tests"];
const TEST_FILE = /\.test\.(ts|tsx|mts|js|mjs)$/;

function listFiles(dir, keep) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : listFiles(path, keep);
    return keep(entry.name) ? [path] : [];
  });
}

const errors = [];
const scenarios = [];
for (const path of listFiles(specsDir, (name) => name.endsWith(".feature"))) {
  const file = relative(root, path);
  const parsed = parseFeature(file.split("/").pop(), readFileSync(path, "utf8"));
  errors.push(...parsed.errors.map((e) => `specs/${e}`));
  scenarios.push(...parsed.scenarios.map((s) => ({ ...s, file })));
}

const tests = TEST_DIRS.flatMap((dir) => listFiles(join(root, dir), (name) => TEST_FILE.test(name))).flatMap(
  (path) => findTestedIds(relative(root, path), readFileSync(path, "utf8")),
);

const backlog = existsSync(backlogFile) ? parseBacklog(readFileSync(backlogFile, "utf8")) : [];
const result = checkCoverage({ scenarios, tests, backlog });
errors.push(...result.errors);

console.log(`Scenarios: ${scenarios.length}, tested: ${result.tested.length}, in untested backlog: ${result.untestedInBacklog.length}`);

if (errors.length > 0) {
  console.error(`\nScenario check failed (${errors.length}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log("Scenario check passed.");
