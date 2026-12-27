import { emptyDay, type DayEntry, type HolidayBalance } from "./types";
import { buildTemplateRawRows, parseRawColumns } from "./excel";
import { schoolClosureDates, type SchoolHoliday, type UserSettings } from "./settings";

/** Calendar date in the user's time zone (toISOString would give the UTC one). */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Only same-site paths are valid redirect targets. */
export function safeNextPath(next: string | null): string {
  return next && /^\/(?![\/\\])/.test(next) ? next : "/";
}

export function buildImportPlan(rows: unknown[][], existing: Record<string, DayEntry>) {
  const examples = new Set(buildTemplateRawRows().map((r) => `${r.Date}|${r.Description}`));
  const days: Record<string, DayEntry> = {};
  for (const d of parseRawColumns(rows)) {
    if (examples.has(`${d.entry_date}|${d.description}`)) continue;
    const base = days[d.entry_date] ?? existing[d.entry_date] ?? emptyDay(d.entry_date);
    days[d.entry_date] = { ...base, ...d };
  }
  const list = Object.values(days);
  const updated = list.filter((d) => existing[d.entry_date]).length;
  return { days: list, updated, added: list.length - updated };
}

/** The "Holidays Count" sheet in DayFlow's own export layout. */
export function parseHolidaysSheet(rows: unknown[][]): HolidayBalance[] {
  const [head = [], ...body] = rows;
  const col = (name: string) => head.findIndex((h) => String(h).trim() === name);
  const required = ["Year", "Entitled", "From Prev Year", "Days Taken"].map(col);
  if (required.includes(-1)) return [];
  const num = (row: unknown[], name: string) => Number(row[col(name)] ?? 0) || 0;
  return body
    .filter((r) => num(r, "Year") >= 1900)
    .map((r) => ({
      year: num(r, "Year"),
      entitled: num(r, "Entitled"),
      from_prev_year: num(r, "From Prev Year"),
      days_taken: num(r, "Days Taken"),
      sick_child1: num(r, "Sick (Child 1)"),
      extra_comp: num(r, "Extra Comp"),
    }));
}

/** Vacation days of a year: from the logged days; the stored figure is used
 *  only for years that have no logged days (e.g. imported history). */
export function daysTaken(balance: HolidayBalance, entries: DayEntry[]): number {
  const ofYear = entries.filter((d) => d.entry_date.startsWith(`${balance.year}-`));
  return ofYear.length ? ofYear.reduce((sum, d) => sum + d.user_vac, 0) : balance.days_taken;
}

type Vacation = Pick<UserSettings, "annualVacationDays" | "carryoverDays">;

/** The balance row to write after saving settings, or null to leave it alone. */
export function vacationUpdate(
  before: Vacation, after: Vacation, stored: HolidayBalance | undefined, year: number
): HolidayBalance | null {
  if (!stored) {
    return {
      year, entitled: after.annualVacationDays, from_prev_year: after.carryoverDays,
      days_taken: 0, sick_child1: 0, extra_comp: 0,
    };
  }
  const entitled = before.annualVacationDays !== after.annualVacationDays ? after.annualVacationDays : stored.entitled;
  const from_prev_year = before.carryoverDays !== after.carryoverDays ? after.carryoverDays : stored.from_prev_year;
  if (entitled === stored.entitled && from_prev_year === stored.from_prev_year) return null;
  return { ...stored, entitled, from_prev_year };
}

/** Freshly loaded days, keeping the local copy of those not yet saved. */
export function mergeLoaded(
  loaded: Record<string, DayEntry>, local: Record<string, DayEntry>, dirty: Set<string>
): Record<string, DayEntry> {
  const merged = { ...loaded };
  for (const date of dirty) if (local[date]) merged[date] = local[date];
  return merged;
}

/** Weekdays on which school is closed, apart from public holidays (the
 *  parent is off too, so those never need cover). */
export function splitHolidayDates(school: SchoolHoliday[], publicHolidays: SchoolHoliday[]) {
  const publicDays = schoolClosureDates(publicHolidays);
  const off = new Set(publicDays);
  return { closed: schoolClosureDates(school).filter((d) => !off.has(d)), publicDays };
}
