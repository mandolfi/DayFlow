export interface TimeSlot {
  start: string;
  end: string;
}

export interface DayEntry {
  entry_date: string; // YYYY-MM-DD
  working: boolean;
  user_vac: number;
  partner_vac: number;
  child1_school_closed: boolean;
  child2_hort_closed: boolean;
  child2_school_closed: boolean;
  user_sick_child1: number;
  partner_sick_child1: number;
  user_sick_child2: number;
  partner_sick_child2: number;
  slots: TimeSlot[];
  hrworks_hours: number | null;
  description: string;
  happiness: number | null;
  gratitude: string[];
  journal: string;
  habits: Record<string, boolean>;
}

export interface HolidayBalance {
  year: number;
  entitled: number;
  from_prev_year: number;
  days_taken: number;
  sick_child1: number;
  extra_comp: number;
}

export function calcHours(slots: TimeSlot[]): number {
  let mins = 0;
  for (const s of slots) {
    if (!s.start || !s.end) continue;
    const [sh, sm] = s.start.split(":").map(Number);
    const [eh, em] = s.end.split(":").map(Number);
    if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) continue;
    let diff = eh * 60 + em - (sh * 60 + sm);
    if (diff < 0) diff += 24 * 60; // overnight slot, e.g. 22:00 -> 01:00
    if (diff > 0) mins += diff;
  }
  return Math.round((mins / 60) * 100) / 100;
}

export function formatHHMM(decimalHours: number): string {
  const totalMins = Math.round(decimalHours * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function isUncovered(d: DayEntry): boolean {
  const schoolClosed =
    d.child1_school_closed || d.child2_hort_closed || d.child2_school_closed;
  const covered = d.user_vac > 0 || d.partner_vac > 0 || d.user_sick_child1 > 0 || d.partner_sick_child1 > 0 || d.user_sick_child2 > 0 || d.partner_sick_child2 > 0;
  return d.working && schoolClosed && !covered;
}

export function emptyDay(date: string): DayEntry {
  const dow = new Date(date + "T12:00:00").getDay();
  return {
    entry_date: date,
    working: dow !== 0 && dow !== 6,
    user_vac: 0,
    partner_vac: 0,
    child1_school_closed: false,
    child2_hort_closed: false,
    child2_school_closed: false,
    user_sick_child1: 0,
    partner_sick_child1: 0,
    user_sick_child2: 0,
    partner_sick_child2: 0,
    slots: [
      { start: "", end: "" },
      { start: "", end: "" },
      { start: "", end: "" },
      { start: "", end: "" },
    ],
    hrworks_hours: null,
    description: "",
    happiness: null,
    gratitude: ["", "", ""],
    journal: "",
    habits: {},
  };
}

// No personal data in the repository: holiday balances start empty and are
// loaded from Supabase (holidays_balance) for the signed-in user.
export const INITIAL_HOLIDAYS_BASELINE: HolidayBalance[] = [];
