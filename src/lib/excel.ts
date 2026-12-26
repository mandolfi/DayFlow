import {
  calcHours,
  emptyDay,
  formatHHMM,
  isUncovered,
  type DayEntry,
  type HolidayBalance,
} from "./types";
import { HABIT_KEYS } from "./i18n";

type Row = Record<string, unknown>;

function normKey(k: string): string {
  return k.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Index of the header row in an array-of-arrays sheet (the original
 *  time plan.xlsx has a title row above the real headers). */
export function findHeaderRowIndex(rows: unknown[][]): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const cells = (rows[i] ?? []).map((c) => normKey(String(c ?? "")));
    if (cells.includes("date") && cells.includes("working")) return i;
  }
  return -1;
}

export function rowsToObjects(rows: unknown[][]): Row[] {
  const headerIdx = findHeaderRowIndex(rows);
  if (headerIdx < 0) return [];
  const headers = (rows[headerIdx] ?? []).map((c) => String(c ?? "").trim());
  const normHeaders = headers.map(normKey);
  // Legacy personal workbook layout: family columns are read by position so
  // no personal names need to live in this codebase.
  const legacy =
    normHeaders.includes("morn-start") && !normHeaders.includes("user vac");
  const out: Row[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const obj: Row = {};
    headers.forEach((h, col) => {
      if (h) obj[normKey(h)] = rows[i]?.[col] ?? "";
    });
    if (legacy) obj["__cols"] = rows[i] ?? [];
    out.push(obj);
  }
  return out;
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function toBool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  const s = String(v ?? "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "x";
}

export function toDateStr(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) {
    // Local calendar date (toISOString would shift by timezone)
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(
      v.getDate()
    ).padStart(2, "0")}`;
  }
  if (typeof v === "number" && v > 20000) {
    // Excel serial date
    return new Date(Math.round((v - 25569) * 86400 * 1000))
      .toISOString()
      .slice(0, 10);
  }
  const s = String(v ?? "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export function toTimeStr(v: unknown): string {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${String(v.getHours()).padStart(2, "0")}:${String(
      v.getMinutes()
    ).padStart(2, "0")}`;
  }
  if (typeof v === "number" && v >= 0 && v < 2) {
    // Excel time fraction (or serial datetime: keep the fractional part)
    const mins = Math.round((v % 1) * 24 * 60);
    if (mins === 0 && v === 0) return "";
    return `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(
      mins % 60
    ).padStart(2, "0")}`;
  }
  const m = String(v ?? "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

const SLOT_COLUMNS: Array<[string, string]> = [
  ["morn-start", "morn-end"],
  ["aft-start", "aft-end"],
  ["even-start", "even-end"],
  ["slot4-start", "slot4-end"],
];

/** Parse the Raw sheet (array-of-arrays, as from XLSX sheet_to_json header:1)
 *  into DayEntry rows. Handles the original workbook layout (title row,
 *  Excel serial dates, time fractions) and DayFlow's own export layout. */
export function parseRawSheet(rows: unknown[][]): DayEntry[] {
  const objects = rowsToObjects(rows);
  const out: DayEntry[] = [];
  for (const r of objects) {
    const dateStr = toDateStr(r["date"]);
    if (!dateStr) continue;
    const cols = (r["__cols"] as unknown[] | undefined) ?? null;
    const pick = (key: string, legacyCol: number) =>
      cols ? cols[legacyCol] : r[key];
    const d = emptyDay(dateStr);
    d.working = toBool(pick("working", 8));
    d.user_vac = toNumber(pick("user vac", 9));
    d.partner_vac = toNumber(pick("partner vac", 10));
    d.child1_school_closed = toBool(pick("child1 school closed", 11));
    d.child2_hort_closed = toBool(pick("child2 hort closed", 12));
    d.child2_school_closed = toBool(pick("child2 school closed", 13));
    d.user_sick_child1 = toNumber(pick("user sick child1", 14));
    d.partner_sick_child1 = toNumber(pick("partner sick child1", 15));
    d.user_sick_child2 = toNumber(pick("user sick child2", 16));
    d.partner_sick_child2 = toNumber(pick("partner sick child2", 17));
    d.description = String(r["description"] ?? "");
    d.hrworks_hours =
      r["in hrworks"] === "" || r["in hrworks"] == null
        ? null
        : toNumber(r["in hrworks"]);
    d.slots = SLOT_COLUMNS.map(([s, e]) => ({
      start: toTimeStr(r[s]),
      end: toTimeStr(r[e]),
    }));
    const happiness = toNumber(r["happiness"]);
    d.happiness = happiness >= 1 && happiness <= 5 ? happiness : null;
    d.gratitude = [1, 2, 3].map((i) => String(r[`gratitude ${i}`] ?? ""));
    d.journal = String(r["journal"] ?? "");
    const habits: Record<string, boolean> = {};
    for (const h of HABIT_KEYS) {
      if (toBool(r[`habit: ${normKey(h)}`])) habits[h] = true;
    }
    d.habits = habits;
    out.push(d);
  }
  return out;
}

export function buildRawExportRows(entries: DayEntry[]): Row[] {
  return [...entries]
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .map((d) => {
      const hrs = calcHours(d.slots);
      const exp = d.working && d.user_vac === 0 ? 8 : 0;
      const row: Row = {
        Date: d.entry_date,
        Working: d.working ? 1 : 0,
        "User vac": d.user_vac || "",
        "Partner Vac": d.partner_vac || "",
        "Child1 School Closed": d.child1_school_closed ? 1 : "",
        "Child2 Hort Closed": d.child2_hort_closed ? 1 : "",
        "Child2 School Closed": d.child2_school_closed ? 1 : "",
        "User sick Child1": d.user_sick_child1 || "",
        "Partner sick Child1": d.partner_sick_child1 || "",
        "User sick Child2": d.user_sick_child2 || "",
        "Partner sick Child2": d.partner_sick_child2 || "",
        Scoperto: isUncovered(d) ? 1 : "",
        "Morn-start": d.slots[0]?.start || "",
        "Morn-end": d.slots[0]?.end || "",
        "Aft-start": d.slots[1]?.start || "",
        "Aft-End": d.slots[1]?.end || "",
        "Even-start": d.slots[2]?.start || "",
        "Even-end": d.slots[2]?.end || "",
        "Slot4-start": d.slots[3]?.start || "",
        "Slot4-end": d.slots[3]?.end || "",
        Description: d.description,
        "in time": formatHHMM(hrs),
        "in numbers": hrs,
        extra: Math.round((hrs - exp) * 100) / 100,
        "In HRWorks": d.hrworks_hours ?? "",
        Diff:
          d.hrworks_hours === null
            ? ""
            : Math.round((d.hrworks_hours - hrs) * 100) / 100,
        Happiness: d.happiness ?? "",
        "Gratitude 1": d.gratitude[0] ?? "",
        "Gratitude 2": d.gratitude[1] ?? "",
        "Gratitude 3": d.gratitude[2] ?? "",
        Journal: d.journal,
      };
      for (const h of HABIT_KEYS) {
        row[`Habit: ${h}`] = d.habits[h] ? 1 : "";
      }
      return row;
    });
}

export function buildHolidaysExportRows(holidays: HolidayBalance[]): Row[] {
  return [...holidays]
    .sort((a, b) => a.year - b.year)
    .map((h) => ({
      Year: h.year,
      Entitled: h.entitled,
      "From Prev Year": h.from_prev_year,
      "Total Entitled": Math.round((h.entitled + h.from_prev_year) * 10) / 10,
      "Days Taken": h.days_taken,
      "Sick (Child 1)": h.sick_child1,
      "Extra Comp": h.extra_comp,
      Remaining:
        Math.round((h.entitled + h.from_prev_year - h.days_taken) * 10) / 10,
    }));
}
