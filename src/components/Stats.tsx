"use client";

import { useMemo, useState } from "react";
import type { DayEntry } from "@/lib/types";
import type { Lang } from "@/lib/i18n";
import { aggregate, byMonth, byWeek, byYear, habitStats, isoWeekKey, moodStats, round1, vacationBlocks } from "@/lib/stats";
import { HABIT_KEYS } from "@/lib/i18n";
import { localDate } from "@/lib/logic";

const L: Record<Lang, Record<string, string>> = {
  en: { title: "Statistics", total: "Hours worked", extra: "Overtime (extra)", regular: "Regular hours",
    avgWeek: "Avg / week", vac: "Vacation days taken", uncovered: "Uncovered days", hrDiff: "HRWorks diff",
    thisWeek: "This week", thisMonth: "This month", yearToDate: "Year to date", perMonth: "Hours per month",
    perYear: "Hours per year", lastWeeks: "Last 12 weeks", month: "Month", year: "Year", week: "Week",
    daysLogged: "Days logged", empty: "No data yet. Import your Excel or log a day to see statistics.",
    sick: "Sick-child days (you)", happiness: "Avg happiness", mood: "Mood", moodAvg: "Avg mood", moodDays: "days logged", last30: "Last 30 days", prev30: "Previous 30", byWeekday: "By weekday", habits: "Habit regularity", habit: "Habit", streak: "Streak", best: "Best", vacBlocks: "Vacation blocks", longest: "Longest block", nextBlock: "Next block", calendarDays: "calendar days", noBlocks: "No vacation blocks in this year.", weekdays: "Mon,Tue,Wed,Thu,Fri,Sat,Sun" },
  it: { title: "Statistiche", total: "Ore lavorate", extra: "Straordinari (extra)", regular: "Ore regolari",
    avgWeek: "Media / settimana", vac: "Giorni di ferie presi", uncovered: "Giorni scoperti", hrDiff: "Diff HRWorks",
    thisWeek: "Questa settimana", thisMonth: "Questo mese", yearToDate: "Anno in corso", perMonth: "Ore per mese",
    perYear: "Ore per anno", lastWeeks: "Ultime 12 settimane", month: "Mese", year: "Anno", week: "Settimana",
    daysLogged: "Giorni registrati", empty: "Nessun dato. Importa il tuo Excel o registra un giorno per vedere le statistiche.",
    sick: "Malattia figli (tu)", happiness: "Felicità media", mood: "Umore (mood)", moodAvg: "Umore medio", moodDays: "giorni registrati", last30: "Ultimi 30 giorni", prev30: "30 precedenti", byWeekday: "Per giorno della settimana", habits: "Regolarità abitudini", habit: "Abitudine", streak: "Serie attuale", best: "Record", vacBlocks: "Ferie in blocco", longest: "Blocco più lungo", nextBlock: "Prossimo blocco", calendarDays: "giorni di calendario", noBlocks: "Nessun blocco di ferie in quest'anno.", weekdays: "Lun,Mar,Mer,Gio,Ven,Sab,Dom" },
  de: { title: "Statistiken", total: "Arbeitsstunden", extra: "Überstunden (Extra)", regular: "Reguläre Stunden",
    avgWeek: "Ø / Woche", vac: "Genommene Urlaubstage", uncovered: "Unabgedeckte Tage", hrDiff: "HRWorks-Differenz",
    thisWeek: "Diese Woche", thisMonth: "Dieser Monat", yearToDate: "Laufendes Jahr", perMonth: "Stunden pro Monat",
    perYear: "Stunden pro Jahr", lastWeeks: "Letzte 12 Wochen", month: "Monat", year: "Jahr", week: "Woche",
    daysLogged: "Erfasste Tage", empty: "Noch keine Daten. Importiere deine Excel-Datei oder erfasse einen Tag.",
    sick: "Kind-krank-Tage (du)", happiness: "Ø Zufriedenheit", mood: "Stimmung", moodAvg: "Ø Stimmung", moodDays: "erfasste Tage", last30: "Letzte 30 Tage", prev30: "Vorherige 30", byWeekday: "Nach Wochentag", habits: "Gewohnheiten-Regelmäßigkeit", habit: "Gewohnheit", streak: "Aktuelle Serie", best: "Rekord", vacBlocks: "Urlaubsblöcke", longest: "Längster Block", nextBlock: "Nächster Block", calendarDays: "Kalendertage", noBlocks: "Keine Urlaubsblöcke in diesem Jahr.", weekdays: "Mo,Di,Mi,Do,Fr,Sa,So" },
};

const MONTHS: Record<Lang, string[]> = {
  en: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
  it: ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"],
  de: ["Jan","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"],
};

function fmt(n: number): string {
  const v = round1(n);
  return `${v > 0 && n !== v ? "" : ""}${v.toLocaleString(undefined, { maximumFractionDigits: 1 })}h`;
}
function signed(n: number): string {
  const v = round1(n);
  return `${v > 0 ? "+" : ""}${v.toLocaleString(undefined, { maximumFractionDigits: 1 })}h`;
}

export default function Stats({ entries, lang }: { entries: DayEntry[]; lang: Lang }) {
  const t = L[lang];
  const years = useMemo(() => byYear(entries).filter((r) => r.hours > 0 || r.vacDays > 0), [entries]);
  const currentYear = String(new Date().getFullYear());
  const [year, setYear] = useState<string>(
    years.some((y) => y.key === currentYear) ? currentYear : years[years.length - 1]?.key ?? currentYear
  );

  const yearEntries = useMemo(() => entries.filter((d) => d.entry_date.startsWith(year)), [entries, year]);
  const totals = useMemo(() => aggregate(yearEntries), [yearEntries]);
  const months = useMemo(() => byMonth(entries, year), [entries, year]);
  const weeks = useMemo(() => byWeek(entries).filter((w) => w.hours > 0).slice(-12), [entries]);

  const today = localDate();
  const thisWeek = aggregate(entries.filter((d) => isoWeekKey(d.entry_date) === isoWeekKey(today)));
  const thisMonth = aggregate(entries.filter((d) => d.entry_date.startsWith(today.slice(0, 7))));
  const ytd = aggregate(entries.filter((d) => d.entry_date.startsWith(currentYear) && d.entry_date <= today));
  const weeksInYear = Math.max(1, byWeek(yearEntries).filter((w) => w.hours > 0).length);
  const mood = useMemo(() => moodStats(entries, year), [entries, year]);
  const habits = useMemo(() => habitStats(entries, HABIT_KEYS, year), [entries, year]);
  const blocks = useMemo(
    () => vacationBlocks(entries).filter((b) => b.start.startsWith(year) || b.end.startsWith(year)),
    [entries, year]
  );
  const longestBlock = blocks.reduce((a, b) => (b.calendarDays > (a?.calendarDays ?? 0) ? b : a), blocks[0]);
  const nextBlock = vacationBlocks(entries).find((b) => b.end >= today);

  if (entries.length === 0) {
    return <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">{t.empty}</div>;
  }

  const maxMonth = Math.max(1, ...months.map((m) => m.hours));
  const maxWeek = Math.max(1, ...weeks.map((w) => w.hours));

  const kpis: { label: string; value: string; accent?: boolean }[] = [
    { label: `${t.total} ${year}`, value: fmt(totals.hours), accent: true },
    { label: `${t.extra} ${year}`, value: signed(totals.extra), accent: true },
    { label: t.regular, value: fmt(totals.regular) },
    { label: t.avgWeek, value: fmt(totals.hours / weeksInYear) },
    { label: t.vac, value: `${round1(totals.vacDays)}` },
    { label: t.daysLogged, value: `${totals.daysLogged}` },
    { label: t.uncovered, value: `${totals.uncovered}` },
    { label: t.hrDiff, value: signed(totals.diff) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900">{t.title}</h2>
        <div className="flex gap-1 flex-wrap">
          {years.map((y) => (
            <button key={y.key} onClick={() => setYear(y.key)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${year === y.key ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"}`}>
              {y.key}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className={`rounded-2xl border p-4 ${k.accent ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-slate-200"}`}>
            <p className={`text-xs ${k.accent ? "text-indigo-200" : "text-slate-500"}`}>{k.label}</p>
            <p className="text-2xl font-bold mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[{ label: t.thisWeek, v: thisWeek }, { label: t.thisMonth, v: thisMonth }, { label: t.yearToDate, v: ytd }].map(({ label, v }) => (
          <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-lg font-bold mt-1">{fmt(v.hours)} <span className={v.extra < 0 ? "text-rose-600" : "text-emerald-600"}>({signed(v.extra)})</span></p>
            <p className="text-xs text-slate-500 mt-1">{t.vac}: {round1(v.vacDays)} · {t.sick}: {round1(v.sickDays)}{v.happinessAvg !== null ? ` · ${t.happiness}: ${round1(v.happinessAvg)}/5` : ""}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h3 className="font-semibold mb-3">{t.perMonth} · {year}</h3>
        <div className="flex items-end gap-2 h-40">
          {months.map((m, i) => (
            <div key={m.key} className="flex-1 flex flex-col items-center gap-1 min-w-0">
              <span className="text-[10px] text-slate-500">{m.hours > 0 ? round1(m.hours) : ""}</span>
              <div className="w-full max-w-10 bg-slate-100 rounded-t-md relative" style={{ height: "110px" }}>
                <div className="absolute bottom-0 w-full bg-indigo-500 rounded-t-md" style={{ height: `${(m.hours / maxMonth) * 110}px` }} />
                {m.extra > 0 && (
                  <div className="absolute bottom-0 w-full bg-amber-400 rounded-t-md" style={{ height: `${(Math.min(m.extra, m.hours) / maxMonth) * 110}px` }} />
                )}
              </div>
              <span className="text-[10px] text-slate-500">{MONTHS[lang][i]}</span>
              <span className={`text-[10px] font-medium ${m.extra < 0 ? "text-rose-600" : "text-emerald-600"}`}>{m.hours > 0 ? signed(m.extra) : ""}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500 mt-2"><span className="inline-block w-3 h-3 bg-indigo-500 rounded-sm align-middle mr-1" />{t.total}<span className="inline-block w-3 h-3 bg-amber-400 rounded-sm align-middle mx-1 ml-3" />{t.extra}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
          <h3 className="font-semibold mb-3">{t.perYear}</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500 border-b">
              <th className="py-2">{t.year}</th><th>{t.total}</th><th>{t.extra}</th><th>{t.regular}</th><th>{t.vac}</th>
            </tr></thead>
            <tbody>
              {years.map((y) => (
                <tr key={y.key} onClick={() => setYear(y.key)}
                  className={`border-b border-slate-100 cursor-pointer hover:bg-slate-50 ${year === y.key ? "bg-indigo-50 font-medium" : ""}`}>
                  <td className="py-2">{y.key}</td><td>{fmt(y.hours)}</td>
                  <td className={y.extra < 0 ? "text-rose-600" : "text-emerald-600"}>{signed(y.extra)}</td>
                  <td>{fmt(y.regular)}</td><td>{round1(y.vacDays)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="font-semibold mb-3">{t.lastWeeks}</h3>
          <div className="space-y-1.5">
            {weeks.map((w) => (
              <div key={w.key} className="flex items-center gap-2 text-xs">
                <span className="w-20 text-slate-500">{w.key}</span>
                <div className="flex-1 bg-slate-100 rounded h-4 relative">
                  <div className="absolute inset-y-0 left-0 bg-indigo-500 rounded" style={{ width: `${(w.hours / maxWeek) * 100}%` }} />
                  {w.extra > 0 && <div className="absolute inset-y-0 left-0 bg-amber-400 rounded" style={{ width: `${(Math.min(w.extra, w.hours) / maxWeek) * 100}%` }} />}
                </div>
                <span className="w-24 text-right font-medium">{fmt(w.hours)} <span className={w.extra < 0 ? "text-rose-600" : "text-emerald-600"}>{signed(w.extra)}</span></span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h3 className="font-semibold mb-3">🏖️ {t.vacBlocks} · {year}</h3>
        {blocks.length === 0 ? <p className="text-sm text-slate-500">{t.noBlocks}</p> : (
          <>
            <div className="flex flex-wrap gap-2 mb-3">
              {blocks.map((b) => (
                <span key={b.start} className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                  {b.start} → {b.end} · {b.calendarDays} {t.calendarDays} ({round1(b.vacDays)}d)
                </span>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {longestBlock && <>{t.longest}: <b>{longestBlock.calendarDays} {t.calendarDays}</b> ({longestBlock.start} → {longestBlock.end})</>}
              {nextBlock && <> · {t.nextBlock}: <b>{nextBlock.start} → {nextBlock.end}</b></>}
            </p>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="font-semibold mb-3">😊 {t.mood} · {year}</h3>
          {mood.count === 0 ? <p className="text-sm text-slate-500">—</p> : (
            <>
              <p className="text-3xl font-black">{mood.avg !== null ? round1(mood.avg) : "—"}<span className="text-base text-slate-400">/5</span>
                <span className="text-xs font-normal text-slate-500 ml-2">{mood.count} {t.moodDays}</span></p>
              <p className="text-xs text-slate-500 mt-1">
                {t.last30}: <b>{mood.last30 !== null ? round1(mood.last30) : "—"}</b> · {t.prev30}: <b>{mood.prev30 !== null ? round1(mood.prev30) : "—"}</b>
                {mood.last30 !== null && mood.prev30 !== null && (
                  <span className={mood.last30 >= mood.prev30 ? "text-emerald-600" : "text-rose-600"}> {mood.last30 >= mood.prev30 ? "▲" : "▼"}</span>
                )}
              </p>
              <div className="flex items-end gap-2 h-24 mt-4">
                {mood.byMonth.map((v, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-[10px] text-slate-500">{v !== null ? round1(v) : ""}</span>
                    <div className="w-full max-w-8 bg-slate-100 rounded-t-md relative" style={{ height: "64px" }}>
                      {v !== null && <div className="absolute bottom-0 w-full bg-gradient-to-t from-amber-400 to-rose-400 rounded-t-md" style={{ height: `${(v / 5) * 64}px` }} />}
                    </div>
                    <span className="text-[10px] text-slate-500">{MONTHS[lang][i]}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-1">
                {mood.distribution.map((n, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-6">{["😖","😕","😐","🙂","😄"][i]} {i + 1}</span>
                    <div className="flex-1 bg-slate-100 rounded h-3"><div className="bg-amber-400 rounded h-3" style={{ width: `${mood.count ? (n / Math.max(1, ...mood.distribution)) * 100 : 0}%` }} /></div>
                    <span className="w-10 text-right text-slate-500">{n}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-3">{t.byWeekday}: {mood.byWeekday.map((v, i) => `${t.weekdays.split(",")[i]} ${v !== null ? round1(v) : "—"}`).join(" · ")}</p>
            </>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
          <h3 className="font-semibold mb-3">🌿 {t.habits}</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500 border-b">
              <th className="py-2">{t.habit}</th><th>30d</th><th>90d</th><th>{year}</th><th>{t.streak}</th><th>{t.best}</th>
            </tr></thead>
            <tbody>
              {habits.map((h) => (
                <tr key={h.key} className="border-b border-slate-100">
                  <td className="py-2 pr-2">{h.key}</td>
                  {[h.last30Pct, h.last90Pct, h.yearPct].map((pct, i) => (
                    <td key={i} className="pr-2">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-10 bg-slate-100 rounded h-2 inline-block"><span className="block bg-emerald-500 rounded h-2" style={{ width: `${pct}%` }} /></span>
                        {pct}%
                      </span>
                    </td>
                  ))}
                  <td>{h.currentStreak > 0 ? `🔥 ${h.currentStreak}` : "—"}</td>
                  <td>{h.bestStreak}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
