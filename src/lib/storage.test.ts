import { describe, expect, test } from "vitest";
import { demoData } from "./defaults";
import { migrate } from "./storage";

describe("migrate", () => {
  test("US-015-S04: an invalid data file is rejected with the reason", () => {
    expect(() => migrate("hello")).toThrow("Invalid data file");
    expect(() => migrate({ ...demoData(), version: 2 })).toThrow("Unsupported data version");
    expect(() => migrate({ version: 1, subjects: [], teachers: [] })).toThrow(
      "Data file is missing subjects, teachers or groups",
    );
  });

  test("keeps valid data and fills in missing fields", () => {
    const { schedules: _schedules, activeScheduleId: _active, ...partial } = demoData();
    const data = migrate(partial);
    expect(data.teachers).toEqual(partial.teachers);
    expect(data.schedules).toEqual([]);
    expect(data.activeScheduleId).toBeNull();
  });
});
