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

export interface VacationBlock {
  start: string; end: string; calendarDays: number; vacDays: number;
}

/** Consecutive vacation periods; weekends between vacation days are bridged. */
export function vacationBlocks(entries: DayEntry[], who: "user" | "partner" = "user"): VacationBlock[] {
  const sorted = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
  const blocks: VacationBlock[] = [];
  let cur: VacationBlock | null = null;
  let lastVac: string | null = null;
  const dayMs = 86400000;
  for (const d of sorted) {
    const vac = who === "user" ? d.user_vac : d.partner_vac;
    if (vac > 0) {
      if (cur && lastVac && (Date.parse(d.entry_date) - Date.parse(lastVac)) / dayMs <= 3) {
        cur.end = d.entry_date;
        cur.vacDays += vac;
        cur.calendarDays = Math.round((Date.parse(cur.end) - Date.parse(cur.start)) / dayMs) + 1;
      } else {
        if (cur) blocks.push(cur);
        cur = { start: d.entry_date, end: d.entry_date, calendarDays: 1, vacDays: vac };
      }
      lastVac = d.entry_date;
    }
  }
  if (cur) blocks.push(cur);
  return blocks;
}

export interface MoodStats {
  avg: number | null; count: number;
  distribution: number[]; // index 0 = mood 1
  byMonth: (number | null)[];
  byWeekday: (number | null)[]; // Mon..Sun
  last30: number | null; prev30: number | null;
}

export function moodStats(entries: DayEntry[], year: string): MoodStats {
  const withMood = entries.filter((d) => d.happiness !== null);
  const avg = (list: DayEntry[]) =>
    list.length ? list.reduce((a, d) => a + (d.happiness ?? 0), 0) / list.length : null;
  const distribution = [0, 0, 0, 0, 0];
  for (const d of withMood) {
    const h = Math.min(5, Math.max(1, Math.round(d.happiness ?? 0)));
    distribution[h - 1] += 1;
  }
  const byMonth = Array.from({ length: 12 }, (_, i) =>
    avg(withMood.filter((d) => d.entry_date.startsWith(`${year}-${String(i + 1).padStart(2, "0")}`))));
  const byWeekday = Array.from({ length: 7 }, (_, i) =>
    avg(withMood.filter((d) => (new Date(d.entry_date + "T12:00:00").getDay() + 6) % 7 === i)));
  const today = new Date().toISOString().slice(0, 10);
  const daysAgo = (n: number) => new Date(Date.parse(today) - n * 86400000).toISOString().slice(0, 10);
  return {
    avg: avg(withMood.filter((d) => d.entry_date.startsWith(year))),
    count: withMood.filter((d) => d.entry_date.startsWith(year)).length,
    distribution, byMonth, byWeekday,
    last30: avg(withMood.filter((d) => d.entry_date > daysAgo(30) && d.entry_date <= today)),
    prev30: avg(withMood.filter((d) => d.entry_date > daysAgo(60) && d.entry_date <= daysAgo(30))),
  };
}

export interface HabitStat {
  key: string; last30Pct: number; last90Pct: number; yearPct: number;
  currentStreak: number; bestStreak: number; totalDone: number;
}

export function habitStats(entries: DayEntry[], keys: readonly string[], year: string): HabitStat[] {
  const byDate = new Map(entries.map((d) => [d.entry_date, d]));
  const today = new Date().toISOString().slice(0, 10);
  const dateStr = (offset: number) => new Date(Date.parse(today) - offset * 86400000).toISOString().slice(0, 10);
  const pct = (key: string, from: string, to: string) => {
    let done = 0, days = 0;
    for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) {
      const ds = new Date(t).toISOString().slice(0, 10);
      days += 1;
      if (byDate.get(ds)?.habits?.[key]) done += 1;
    }
    return days ? Math.round((done / days) * 100) : 0;
  };
  return keys.map((key) => {
    let streak = 0;
    for (let i = 0; i < 3650; i++) {
      if (byDate.get(dateStr(i))?.habits?.[key]) streak += 1;
      else if (i === 0) continue; // today not logged yet does not break the streak
      else break;
    }
    let best = 0, run = 0, totalDone = 0;
    const sorted = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    let prev: string | null = null;
    for (const d of sorted) {
      if (d.habits?.[key]) {
        totalDone += 1;
        run = prev && (Date.parse(d.entry_date) - Date.parse(prev)) === 86400000 ? run + 1 : 1;
        best = Math.max(best, run);
        prev = d.entry_date;
      } else { run = 0; prev = null; }
    }
    return {
      key,
      last30Pct: pct(key, dateStr(29), today),
      last90Pct: pct(key, dateStr(89), today),
      yearPct: pct(key, `${year}-01-01`, year === today.slice(0, 4) ? today : `${year}-12-31`),
      currentStreak: streak, bestStreak: best, totalDone,
    };
  });
}
