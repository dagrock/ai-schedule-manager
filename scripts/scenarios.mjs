// Pure helpers for the scenario coverage check.
// No file system access here, so the logic can be unit tested.
// The CLI that reads files lives in check-scenarios.mjs.

/** A scenario ID: story 7, scenario 2 is "US-007-S02". */
export const ID_PATTERN = /US-\d{3}-S\d{2}/;

const SCENARIO_LINE = /^\s*Scenario( Outline)?:/;
const TAG_LINE = /^\s*@/;
const FEATURE_LINE = /^\s*Feature:/;

// A test whose title starts with an ID, e.g. test("US-007-S02: ...") or it.fails("US-007-S02 ...").
// Group 1 holds modifiers such as ".fails" or ".skip", group 2 the ID.
const TEST_TITLE =
  /\b(?:test|it)((?:\.\w+)*)\s*\(\s*["'`](US-\d{3}-S\d{2})\b/g;

const NOT_RUN = new Set(["skip", "todo"]);

/**
 * Reads the scenarios of one .feature file.
 * @param {string} fileName for example "US-007.feature" or "US-007-teacher-hours.feature"
 * @param {string} text the file contents
 * @returns {{ scenarios: { id: string, line: number, title: string }[], errors: string[] }}
 */
export function parseFeature(fileName, text) {
  const scenarios = [];
  const errors = [];
  const fileStory = fileName.match(/^(US-\d{3})/)?.[1];
  if (!fileStory) {
    errors.push(`${fileName}: file name must start with a story ID, like US-007.feature`);
  }

  let pendingTags = [];
  text.split("\n").forEach((line, index) => {
    const lineNumber = index + 1;
    if (TAG_LINE.test(line)) {
      pendingTags.push(...line.trim().split(/\s+/));
      return;
    }
    if (FEATURE_LINE.test(line)) {
      pendingTags = [];
      return;
    }
    if (!SCENARIO_LINE.test(line)) return;

    const title = line.replace(SCENARIO_LINE, "").trim();
    const ids = pendingTags
      .map((tag) => tag.replace(/^@/, ""))
      .filter((tag) => ID_PATTERN.test(tag));
    pendingTags = [];

    const where = `${fileName}:${lineNumber}`;
    if (ids.length !== 1) {
      errors.push(`${where}: scenario "${title}" needs exactly one ID tag like @US-007-S02 (found ${ids.length})`);
      return;
    }
    const id = ids[0];
    if (fileStory && !id.startsWith(`${fileStory}-`)) {
      errors.push(`${where}: ${id} belongs to another story than this file (${fileStory})`);
    }
    scenarios.push({ id, line: lineNumber, title });
  });

  return { scenarios, errors };
}

/**
 * Finds the scenario IDs that tests point to.
 * @param {string} fileName
 * @param {string} text the test file contents
 * @returns {{ id: string, file: string, runs: boolean }[]}
 */
export function findTestedIds(fileName, text) {
  const found = [];
  for (const match of text.matchAll(TEST_TITLE)) {
    const modifiers = match[1].split(".").filter(Boolean);
    const runs = !modifiers.some((m) => NOT_RUN.has(m));
    found.push({ id: match[2], file: fileName, runs });
  }
  return found;
}

/**
 * Reads the backlog of scenarios allowed to be untested for now.
 * One ID per line, "#" starts a comment.
 * @param {string} text
 * @returns {string[]}
 */
export function parseBacklog(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim())
    .filter(Boolean);
}

/**
 * Compares scenarios with tests.
 * @param {{ scenarios: { id: string, file: string, line: number }[], tests: { id: string, file: string, runs: boolean }[], backlog: string[] }} input
 * @returns {{ errors: string[], tested: string[], untestedInBacklog: string[] }}
 */
export function checkCoverage({ scenarios, tests, backlog }) {
  const errors = [];

  const seen = new Map();
  for (const s of scenarios) {
    const first = seen.get(s.id);
    if (first) {
      errors.push(`${s.id} is used twice: ${first.file}:${first.line} and ${s.file}:${s.line}`);
    } else {
      seen.set(s.id, s);
    }
  }

  const testedIds = new Set(tests.filter((t) => t.runs).map((t) => t.id));
  const backlogIds = new Set(backlog);

  for (const t of tests) {
    if (!seen.has(t.id)) {
      errors.push(`${t.file}: test points to ${t.id}, which is not a scenario in specs/`);
    }
  }

  for (const id of backlogIds) {
    if (!seen.has(id)) {
      errors.push(`specs/untested-backlog.txt lists ${id}, which is not a scenario in specs/`);
    } else if (testedIds.has(id)) {
      errors.push(`${id} now has a test: remove it from specs/untested-backlog.txt`);
    }
  }

  const tested = [];
  const untestedInBacklog = [];
  for (const [id, s] of seen) {
    if (testedIds.has(id)) {
      tested.push(id);
      continue;
    }
    if (backlogIds.has(id)) {
      untestedInBacklog.push(id);
    } else {
      errors.push(`${s.file}:${s.line}: ${id} has no test. Add a test whose title starts with "${id}"`);
    }
  }

  return { errors, tested, untestedInBacklog };
}
