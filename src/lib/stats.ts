import { calcHours, isUncovered, type DayEntry } from "./types";

export interface DayStats {
  hours: number;
  extra: number;
  regular: number;
}

/**
 * Same rule as the original Excel "extra" column:
 *   =IF(AND(hours<>0, working=1, vac<>1), hours - 8*(working - vac), hours)
 * No hours logged -> extra 0 (not -8). Full vacation -> extra = hours.
 * Half vacation -> expected 4h. Regular = total - extra.
 */
export function dayStats(d: DayEntry): DayStats {
  const hours = calcHours(d.slots);
  const extra =
    hours !== 0 && d.working && d.user_vac !== 1
      ? hours - 8 * (1 - d.user_vac)
      : hours;
  return { hours, extra, regular: hours - extra };
}

export interface Totals {
  hours: number;
  extra: number;
  regular: number;
  hrworks: number;
  diff: number;
  vacDays: number;
  partnerVacDays: number;
  sickDays: number;
  uncovered: number;
  workingDays: number;
  daysLogged: number;
  happinessAvg: number | null;
}

export function aggregate(entries: DayEntry[]): Totals {
  const t: Totals = {
    hours: 0, extra: 0, regular: 0, hrworks: 0, diff: 0,
    vacDays: 0, partnerVacDays: 0, sickDays: 0, uncovered: 0,
    workingDays: 0, daysLogged: 0, happinessAvg: null,
  };
  let hapSum = 0, hapCount = 0;
  for (const d of entries) {
    const s = dayStats(d);
    t.hours += s.hours;
    t.extra += s.extra;
    t.regular += s.regular;
    if (d.hrworks_hours !== null) {
      t.hrworks += d.hrworks_hours;
      t.diff += d.hrworks_hours - s.hours;
    }
    t.vacDays += d.user_vac;
    t.partnerVacDays += d.partner_vac;
    t.sickDays += d.user_sick_child1 + d.user_sick_child2;
    if (isUncovered(d)) t.uncovered += 1;
    if (d.working) t.workingDays += 1;
    if (s.hours > 0) t.daysLogged += 1;
    if (d.happiness !== null) { hapSum += d.happiness; hapCount += 1; }
  }
  t.happinessAvg = hapCount ? hapSum / hapCount : null;
  return t;
}

export interface PeriodRow extends Totals { key: string; label: string }

function groupBy(entries: DayEntry[], keyFn: (d: DayEntry) => string): PeriodRow[] {
  const map = new Map<string, DayEntry[]>();
  for (const d of entries) {
    const k = keyFn(d);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(d);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => ({ key, label: key, ...aggregate(list) }));
}

export function byYear(entries: DayEntry[]): PeriodRow[] {
  return groupBy(entries, (d) => d.entry_date.slice(0, 4));
}

export function byMonth(entries: DayEntry[], year: string): PeriodRow[] {
  const rows = groupBy(
    entries.filter((d) => d.entry_date.startsWith(year)),
    (d) => d.entry_date.slice(5, 7)
  );
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return Array.from({ length: 12 }, (_, i) => {
    const k = String(i + 1).padStart(2, "0");
    return byKey.get(k) ?? { key: k, label: k, ...aggregate([]) };
  });
}

/** ISO-8601 week key, e.g. 2026-W52 (matches Excel WEEKNUM(...,2) closely). */
export function isoWeekKey(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00Z");
  const day = (d.getUTCDay() + 6) % 7; // Mon=0
  d.setUTCDate(d.getUTCDate() - day + 3); // Thursday of this week
  const year = d.getUTCFullYear();
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export function byWeek(entries: DayEntry[]): PeriodRow[] {
  return groupBy(entries, (d) => isoWeekKey(d.entry_date));
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
