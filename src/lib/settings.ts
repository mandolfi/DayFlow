export interface ChildSettings {
  name: string;
  birthDate: string; // YYYY-MM-DD or ""
  schoolYear: string; // e.g. "5. Klasse Gymnasium"
  country: "DE" | "IT";
  region: string; // subdivision code, e.g. DE-BY
}

export interface UserSettings {
  partnerName: string;
  child1: ChildSettings;
  child2: ChildSettings;
  annualVacationDays: number;
  carryoverDays: number;
}

export const DEFAULT_SETTINGS: UserSettings = {
  partnerName: "",
  child1: { name: "", birthDate: "", schoolYear: "", country: "DE", region: "DE-BY" },
  child2: { name: "", birthDate: "", schoolYear: "", country: "DE", region: "DE-BY" },
  annualVacationDays: 30,
  carryoverDays: 0,
};

export function ageFromBirthDate(birthDate: string): number | null {
  if (!birthDate) return null;
  const b = new Date(birthDate + "T12:00:00");
  if (isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) age -= 1;
  return age;
}

export interface SchoolHoliday {
  startDate: string;
  endDate: string;
  name: string;
}

/**
 * OpenHolidays API (free, no key): official school holidays per region.
 * Germany has full regional school calendars; Italy currently has no
 * school-holiday data there, so we fall back to national public holidays
 * (schools are closed those days too) and say so in the UI.
 */
export async function fetchSchoolCalendar(
  country: "DE" | "IT", region: string, fromYear: number, toYear: number, lang: string
): Promise<{ items: SchoolHoliday[]; kind: "school" | "public"; publicHolidays: SchoolHoliday[] }> {
  const base = {
    countryIsoCode: country,
    validFrom: `${fromYear}-01-01`,
    validTo: `${toYear}-12-31`,
    languageIsoCode: lang.toUpperCase(),
  };
  const parse = (data: Record<string, unknown>[]): SchoolHoliday[] =>
    data.map((h) => ({
      startDate: String(h.startDate),
      endDate: String(h.endDate ?? h.startDate),
      name: Array.isArray(h.name) && h.name[0] ? String((h.name[0] as Record<string, unknown>).text ?? "") : "",
    })).sort((a, b) => a.startDate.localeCompare(b.startDate));

  const get = async (path: string, params: URLSearchParams) => {
    const res = await fetch(`https://openholidaysapi.org/${path}?${params}`);
    if (!res.ok) throw new Error(`OpenHolidays API ${res.status}`);
    return (await res.json()) as Record<string, unknown>[];
  };
  const params = new URLSearchParams(base);
  if (region) params.set("subdivisionCode", region);
  const [school, pub] = await Promise.all([
    get("SchoolHolidays", params).then(parse),
    get("PublicHolidays", new URLSearchParams(base)),
  ]);
  const publicHolidays = parse(pub.filter((h) =>
    h.nationwide !== false ||
    (Array.isArray(h.subdivisions) && h.subdivisions.some((s) => (s as { code?: string }).code === region))));
  if (school.length > 0) return { items: school, kind: "school", publicHolidays };
  return { items: publicHolidays, kind: "public", publicHolidays };
}

export interface Subdivision { code: string; name: string }

export async function fetchSubdivisions(country: "DE" | "IT", lang: string): Promise<Subdivision[]> {
  const res = await fetch(
    `https://openholidaysapi.org/Subdivisions?countryIsoCode=${country}&languageIsoCode=${lang.toUpperCase()}`
  );
  if (!res.ok) throw new Error(`OpenHolidays API ${res.status}`);
  const data = await res.json();
  return (data as Record<string, unknown>[]).filter((s) => String(s.code).split("-").length === 2).map((s) => ({
    code: String(s.code),
    name: Array.isArray(s.name) && s.name[0] ? String((s.name[0] as Record<string, unknown>).text ?? s.code) : String(s.code),
  })).sort((a, b) => a.name.localeCompare(b.name));
}

/** All Mon-Fri dates covered by the given holiday ranges. */
export function schoolClosureDates(holidays: SchoolHoliday[]): string[] {
  const dates: string[] = [];
  for (const h of holidays) {
    for (let t = Date.parse(h.startDate); t <= Date.parse(h.endDate); t += 86400000) {
      const d = new Date(t);
      const dow = d.getUTCDay();
      if (dow !== 0 && dow !== 6) dates.push(d.toISOString().slice(0, 10));
    }
  }
  return Array.from(new Set(dates)).sort();
}
