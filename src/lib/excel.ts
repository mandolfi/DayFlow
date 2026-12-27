import {
  calcHours,
  emptyDay,
  formatHHMM,
  isUncovered,
  type DayEntry,
  type HolidayBalance,
} from "./types";
import { HABIT_KEYS } from "./i18n";
import { dayStats } from "./stats";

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

export type ParsedDay = Partial<DayEntry> & { entry_date: string };

/** Parse the Raw sheet (array-of-arrays, as from XLSX sheet_to_json header:1).
 *  Each row holds only the fields whose column exists in the file, so an
 *  import can leave everything else untouched. */
export function parseRawColumns(rows: unknown[][]): ParsedDay[] {
  const out: ParsedDay[] = [];
  for (const r of rowsToObjects(rows)) {
    const dateStr = toDateStr(r["date"]);
    if (!dateStr) continue;
    const cols = (r["__cols"] as unknown[] | undefined) ?? null;
    const d: ParsedDay = { entry_date: dateStr };
    const pick = <K extends keyof DayEntry>(field: K, key: string, legacyCol: number, convert: (v: unknown) => DayEntry[K]) => {
      const present = cols ? legacyCol < cols.length : key in r;
      if (present) d[field] = convert(cols ? cols[legacyCol] : r[key]);
    };
    pick("working", "working", 8, toBool);
    pick("user_vac", "user vac", 9, toNumber);
    pick("partner_vac", "partner vac", 10, toNumber);
    pick("child1_school_closed", "child1 school closed", 11, toBool);
    pick("child2_hort_closed", "child2 hort closed", 12, toBool);
    pick("child2_school_closed", "child2 school closed", 13, toBool);
    pick("user_sick_child1", "user sick child1", 14, toNumber);
    pick("partner_sick_child1", "partner sick child1", 15, toNumber);
    pick("user_sick_child2", "user sick child2", 16, toNumber);
    pick("partner_sick_child2", "partner sick child2", 17, toNumber);
    if ("description" in r) d.description = String(r["description"] ?? "");
    if ("in hrworks" in r)
      d.hrworks_hours = r["in hrworks"] === "" || r["in hrworks"] == null ? null : toNumber(r["in hrworks"]);
    if (SLOT_COLUMNS.some(([s, e]) => s in r || e in r))
      d.slots = SLOT_COLUMNS.map(([s, e]) => ({ start: toTimeStr(r[s]), end: toTimeStr(r[e]) }));
    if ("happiness" in r) {
      const happiness = toNumber(r["happiness"]);
      d.happiness = happiness >= 1 && happiness <= 5 ? happiness : null;
    }
    if ("gratitude 1" in r) d.gratitude = [1, 2, 3].map((i) => String(r[`gratitude ${i}`] ?? ""));
    if ("journal" in r) d.journal = String(r["journal"] ?? "");
    const habitCols = HABIT_KEYS.filter((h) => `habit: ${normKey(h)}` in r);
    if (habitCols.length > 0)
      d.habits = Object.fromEntries(habitCols.filter((h) => toBool(r[`habit: ${normKey(h)}`])).map((h) => [h, true]));
    out.push(d);
  }
  return out;
}

export function parseRawSheet(rows: unknown[][]): DayEntry[] {
  return parseRawColumns(rows).map((d) => ({ ...emptyDay(d.entry_date), ...d }));
}

export function buildRawExportRows(entries: DayEntry[]): Row[] {
  return [...entries]
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .map((d) => {
      const hrs = calcHours(d.slots);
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
        extra: Math.round(dayStats(d).extra * 100) / 100,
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

/** Example rows for the downloadable import template (generic demo data). */
export function buildTemplateRawRows(): Row[] {
  const base = {
    working: true, user_vac: 0, partner_vac: 0,
    child1_school_closed: false, child2_hort_closed: false, child2_school_closed: false,
    user_sick_child1: 0, partner_sick_child1: 0, user_sick_child2: 0, partner_sick_child2: 0,
    hrworks_hours: null, happiness: null, gratitude: ["", "", ""], journal: "", habits: {},
  };
  const samples: DayEntry[] = [
    { ...base, entry_date: "2027-01-04", description: "Example: normal working day",
      slots: [{ start: "08:30", end: "12:30" }, { start: "13:30", end: "17:30" }, { start: "", end: "" }, { start: "", end: "" }],
      hrworks_hours: 8, happiness: 4 },
    { ...base, entry_date: "2027-01-05", description: "Example: half day vacation",
      user_vac: 0.5,
      slots: [{ start: "08:30", end: "12:30" }, { start: "", end: "" }, { start: "", end: "" }, { start: "", end: "" }] },
    { ...base, entry_date: "2027-01-06", description: "Example: school closed, partner on vacation",
      partner_vac: 1, child1_school_closed: true,
      slots: [{ start: "09:00", end: "12:00" }, { start: "13:00", end: "18:00" }, { start: "", end: "" }, { start: "", end: "" }] },
    { ...base, entry_date: "2027-01-07", description: "Example: evening slot past midnight counts",
      slots: [{ start: "08:30", end: "12:30" }, { start: "13:30", end: "17:00" }, { start: "22:00", end: "01:00" }, { start: "", end: "" }] },
    { ...base, entry_date: "2027-01-08", description: "Example: full vacation day", user_vac: 1,
      slots: [{ start: "", end: "" }, { start: "", end: "" }, { start: "", end: "" }, { start: "", end: "" }] },
  ];
  return buildRawExportRows(samples);
}

export const TEMPLATE_INSTRUCTIONS: string[][] = [
  ["DayFlow import template — Instructions / Istruzioni / Anleitung"],
  [""],
  ["EN: Fill the Raw sheet, one row per day. Keep the header row unchanged."],
  ["EN: Date = YYYY-MM-DD. Working = 1/0. Vacations and sick days = 0, 0.5 or 1."],
  ["EN: Time slots in HH:MM (24h). Overnight slots work too (22:00 -> 01:00)."],
  ["EN: Delete the example rows or overwrite them, then import this file in DayFlow (Excel tab)."],
  ["EN: Extra/overtime is computed by DayFlow; the extra column here is only informative."],
  [""],
  ["IT: Compila il foglio Raw, una riga per giorno. Non cambiare la riga di intestazione."],
  ["IT: Date = AAAA-MM-GG. Working = 1/0. Ferie e malattia = 0, 0.5 o 1."],
  ["IT: Fasce orarie in HH:MM (24h). Funzionano anche le fasce notturne (22:00 -> 01:00)."],
  ["IT: Cancella le righe di esempio o sovrascrivile, poi importa il file in DayFlow (tab Excel)."],
  ["IT: Gli straordinari li calcola DayFlow; la colonna extra qui è solo informativa."],
  [""],
  ["DE: Fülle das Blatt Raw aus, eine Zeile pro Tag. Kopfzeile unverändert lassen."],
  ["DE: Date = JJJJ-MM-TT. Working = 1/0. Urlaub und Krankheit = 0, 0.5 oder 1."],
  ["DE: Zeitblöcke in HH:MM (24h). Nachtschichten funktionieren auch (22:00 -> 01:00)."],
  ["DE: Beispielzeilen löschen oder überschreiben, dann die Datei in DayFlow importieren (Excel-Tab)."],
  ["DE: Überstunden berechnet DayFlow; die Spalte extra ist hier nur informativ."],
];
