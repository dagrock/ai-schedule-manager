import { describe, expect, test } from "vitest";
import { checkCoverage, findTestedIds, parseBacklog, parseFeature } from "./scenarios.mjs";

const feature = `Feature: Teacher hours cap

  @US-007-S01
  Scenario: A teacher never goes over the weekly limit
    Given a part-time teacher with 10 periods

  @smoke @US-007-S02
  Scenario Outline: Extra periods stay unassigned
    Given <periods> periods
`;

describe("parseFeature", () => {
  test("reads one ID per scenario", () => {
    const { scenarios, errors } = parseFeature("US-007.feature", feature);
    expect(errors).toEqual([]);
    expect(scenarios.map((s) => s.id)).toEqual(["US-007-S01", "US-007-S02"]);
  });

  test("reports a scenario without an ID", () => {
    const { errors } = parseFeature("US-007.feature", "Feature: x\n  Scenario: no tag\n");
    expect(errors[0]).toContain("needs exactly one ID tag");
  });

  test("reports an ID from another story", () => {
    const { errors } = parseFeature("US-007.feature", "@US-008-S01\nScenario: wrong file\n");
    expect(errors[0]).toContain("belongs to another story");
  });

  test("reports a file name without a story ID", () => {
    const { errors } = parseFeature("hours.feature", "");
    expect(errors[0]).toContain("must start with a story ID");
  });
});

describe("findTestedIds", () => {
  test("finds IDs at the start of test titles", () => {
    const text = `
      test("US-007-S01: never over the limit", () => {});
      it.fails('US-007-S02 known bug', () => {});
      test.skip(\`US-007-S03 later\`, () => {});
      test("mentions US-007-S04 in the middle", () => {});
    `;
    expect(findTestedIds("a.test.ts", text)).toEqual([
      { id: "US-007-S01", file: "a.test.ts", runs: true },
      { id: "US-007-S02", file: "a.test.ts", runs: true },
      { id: "US-007-S03", file: "a.test.ts", runs: false },
    ]);
  });
});

describe("parseBacklog", () => {
  test("ignores comments and blank lines", () => {
    expect(parseBacklog("# header\nUS-001-S01\n\nUS-001-S02 # UI test needed\n")).toEqual([
      "US-001-S01",
      "US-001-S02",
    ]);
  });
});

describe("checkCoverage", () => {
  const scenario = (id: string) => ({ id, file: "specs/US-007.feature", line: 1 });
  const testFor = (id: string, runs = true) => ({ id, file: "a.test.ts", runs });

  test("passes when every scenario has a test", () => {
    const result = checkCoverage({ scenarios: [scenario("US-007-S01")], tests: [testFor("US-007-S01")], backlog: [] });
    expect(result.errors).toEqual([]);
    expect(result.tested).toEqual(["US-007-S01"]);
  });

  test("fails when a scenario has no test", () => {
    const result = checkCoverage({ scenarios: [scenario("US-007-S01")], tests: [], backlog: [] });
    expect(result.errors[0]).toContain("US-007-S01 has no test");
  });

  test("a skipped test does not count", () => {
    const result = checkCoverage({
      scenarios: [scenario("US-007-S01")],
      tests: [testFor("US-007-S01", false)],
      backlog: [],
    });
    expect(result.errors[0]).toContain("has no test");
  });

  test("allows untested scenarios listed in the backlog", () => {
    const result = checkCoverage({ scenarios: [scenario("US-007-S01")], tests: [], backlog: ["US-007-S01"] });
    expect(result.errors).toEqual([]);
    expect(result.untestedInBacklog).toEqual(["US-007-S01"]);
  });

  test("fails when a backlog entry already has a test, so the backlog only shrinks", () => {
    const result = checkCoverage({
      scenarios: [scenario("US-007-S01")],
      tests: [testFor("US-007-S01")],
      backlog: ["US-007-S01"],
    });
    expect(result.errors[0]).toContain("remove it from specs/untested-backlog.txt");
  });

  test("fails when a test points to a scenario that does not exist", () => {
    const result = checkCoverage({ scenarios: [], tests: [testFor("US-009-S01")], backlog: [] });
    expect(result.errors[0]).toContain("not a scenario");
  });

  test("fails when an ID is used twice", () => {
    const result = checkCoverage({
      scenarios: [scenario("US-007-S01"), scenario("US-007-S01")],
      tests: [testFor("US-007-S01")],
      backlog: [],
    });
    expect(result.errors[0]).toContain("used twice");
  });
});
