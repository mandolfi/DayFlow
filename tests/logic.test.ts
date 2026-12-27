import { describe, expect, test } from "vitest";
import {
  buildImportPlan, daysTaken, localDate, mergeLoaded, parseHolidaysSheet,
  safeNextPath, splitHolidayDates, vacationUpdate,
} from "@/lib/logic";
import { buildHolidaysExportRows, buildRawExportRows, buildTemplateRawRows, parseRawSheet } from "@/lib/excel";
import { emptyDay, type DayEntry } from "@/lib/types";

const day = (date: string, patch: Partial<DayEntry> = {}): DayEntry => ({ ...emptyDay(date), ...patch });
const sheet = (rows: Record<string, unknown>[]) => {
  const head = Object.keys(rows[0]);
  return [head, ...rows.map((r) => head.map((h) => r[h]))];
};

describe("one overtime rule everywhere", () => {
  test("Excel export: nothing logged is 0, half vacation + 4h is 0", () => {
    const rows = buildRawExportRows([
      day("2026-01-05"),
      day("2026-01-06", { user_vac: 0.5, slots: [{ start: "08:00", end: "12:00" }, ...emptyDay("x").slots.slice(1)] }),
    ]);
    expect(rows.map((r) => r.extra)).toEqual([0, 0]);
  });
});

describe("import keeps what the file does not contain", () => {
  const existing = day("2026-01-08", { journal: "kept", happiness: 4, habits: { "10K steps": true }, gratitude: ["a", "", ""] });
  const legacy = [["Date", "Working", "Morn-start", "Morn-end"], ["2026-01-08", 1, "09:00", "17:00"]];

  test("absent columns are preserved, present ones overwrite", () => {
    const plan = buildImportPlan(legacy, { "2026-01-08": existing });
    expect(plan.days[0]).toMatchObject({ journal: "kept", happiness: 4, habits: { "10K steps": true }, gratitude: ["a", "", ""] });
    expect(plan.days[0].slots[0]).toEqual({ start: "09:00", end: "17:00" });
    expect(plan.updated).toBe(1);
    expect(plan.added).toBe(0);
  });
  test("untouched template example rows are skipped", () => {
    const plan = buildImportPlan(sheet(buildTemplateRawRows()), {});
    expect(plan.days).toEqual([]);
  });
  test("export then import is lossless", () => {
    const d = day("2026-01-08", { journal: "x", happiness: 3, hrworks_hours: 8, gratitude: ["a", "b", "c"] });
    expect(buildImportPlan(sheet(buildRawExportRows([d])), {}).days[0]).toEqual(d);
    expect(parseRawSheet(sheet(buildRawExportRows([d])))[0]).toEqual(d);
  });
});

describe("holiday balances", () => {
  const h = { year: 2025, entitled: 30, from_prev_year: 2, days_taken: 7, sick_child1: 1, extra_comp: 0.5 };
  test("Holidays Count sheet round trips", () => {
    expect(parseHolidaysSheet(sheet(buildHolidaysExportRows([h])))).toEqual([h]);
  });
  test("days taken come from logged days; stored value only for years without days", () => {
    const entries = [day("2026-03-02", { user_vac: 1 }), day("2026-03-03", { user_vac: 0.5 })];
    expect(daysTaken({ ...h, year: 2026, days_taken: 0 }, entries)).toBe(1.5);
    expect(daysTaken(h, entries)).toBe(7);
  });
  test("saving unrelated settings does not touch the balance", () => {
    const form = { annualVacationDays: 32, carryoverDays: 4 };
    expect(vacationUpdate(form, form, { ...h, year: 2026 }, 2026)).toBeNull();
    expect(vacationUpdate(form, form, undefined, 2026)).toMatchObject({ year: 2026, entitled: 32, from_prev_year: 4 });
  });
  test("changing one value keeps the other stored ones", () => {
    const stored = { ...h, year: 2026, entitled: 32, from_prev_year: 4 };
    const before = { annualVacationDays: 32, carryoverDays: 4 };
    expect(vacationUpdate(before, { ...before, carryoverDays: 5 }, stored, 2026)).toEqual({ ...stored, from_prev_year: 5 });
  });
});

describe("loading", () => {
  test("a reload never replaces unsaved days", () => {
    const loaded = { a: day("2026-01-05", { journal: "db" }), b: day("2026-01-06") };
    const local = { a: day("2026-01-05", { journal: "typing" }) };
    expect(mergeLoaded(loaded, local, new Set(["a"])).a.journal).toBe("typing");
    expect(mergeLoaded(loaded, local, new Set()).a.journal).toBe("db");
  });
});

describe("school holidays", () => {
  test("public holidays are not school closures", () => {
    const school = [{ startDate: "2026-12-24", endDate: "2026-12-28", name: "Christmas" }];
    const pub = [{ startDate: "2026-12-25", endDate: "2026-12-25", name: "Christmas Day" }];
    expect(splitHolidayDates(school, pub)).toEqual({ closed: ["2026-12-24", "2026-12-28"], publicDays: ["2026-12-25"] });
  });
});

describe("small fixes", () => {
  test("today is the local date, not the UTC one", () => {
    expect(localDate(new Date(2027, 0, 1, 0, 30))).toBe("2027-01-01");
  });
  test("redirect target stays on this site", () => {
    for (const bad of ["@evil.com", ".evil.com", "//evil.com", "/\\evil.com", "https://evil.com", null])
      expect(safeNextPath(bad)).toBe("/");
    expect(safeNextPath("/reset-password")).toBe("/reset-password");
  });
});
