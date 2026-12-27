"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import {
  ageFromBirthDate, fetchSchoolCalendar, fetchSubdivisions,
  type ChildSettings, type SchoolHoliday, type Subdivision, type UserSettings,
} from "@/lib/settings";
import { splitHolidayDates } from "@/lib/logic";

const L: Record<Lang, Record<string, string>> = {
  en: { title: "Settings", family: "Family", partner: "Partner name", child: "Child", name: "Name",
    birth: "Date of birth", age: "years old", schoolYear: "School / year attending", schoolYearPh: "e.g. Year 5, Gymnasium",
    country: "School country", region: "Region / state", calendar: "School calendar",
    importCal: "Import school holidays", importing: "Loading…", apply: "Apply closures to my days",
    applied: "school-closure days marked", preview: "periods found", publicNote: "Italy: regional school breaks are not in the open API yet. Public holidays need no cover, so nothing is marked automatically: add the school breaks by hand in the Grid. Applying removes marks an earlier import put on public holidays.",
    vacation: "Vacation entitlement", annual: "Vacation days per year", carry: "Carried over from last year",
    save: "Save settings", saved: "Settings saved", germany: "Germany", italy: "Italy",
    calHint: "Imports the current and next year and marks school-closed days (Mon–Fri) for this child. Your other data on those days is kept." },
  it: { title: "Impostazioni", family: "Famiglia", partner: "Nome partner", child: "Figlio/a", name: "Nome",
    birth: "Data di nascita", age: "anni", schoolYear: "Scuola / anno che frequenta", schoolYearPh: "es. 5ª classe, Gymnasium",
    country: "Paese della scuola", region: "Regione / Land", calendar: "Calendario scolastico",
    importCal: "Importa vacanze scolastiche", importing: "Caricamento…", apply: "Applica chiusure ai miei giorni",
    applied: "giorni di chiusura scuola segnati", preview: "periodi trovati", publicNote: "Italia: le vacanze scolastiche regionali non sono ancora nell'API aperta. Nei festivi non serve copertura, quindi non viene segnato nulla in automatico: aggiungi le chiusure a mano nella Griglia. Applicando, spariscono i segni messi sui festivi da un import precedente.",
    vacation: "Ferie a disposizione", annual: "Giorni di ferie all'anno", carry: "Riportati dall'anno scorso",
    save: "Salva impostazioni", saved: "Impostazioni salvate", germany: "Germania", italy: "Italia",
    calHint: "Importa anno corrente e prossimo e segna i giorni di scuola chiusa (lun–ven) per questo figlio. Gli altri dati di quei giorni restano." },
  de: { title: "Einstellungen", family: "Familie", partner: "Name des Partners", child: "Kind", name: "Name",
    birth: "Geburtsdatum", age: "Jahre alt", schoolYear: "Schule / Jahrgang", schoolYearPh: "z. B. 5. Klasse, Gymnasium",
    country: "Land der Schule", region: "Region / Bundesland", calendar: "Schulkalender",
    importCal: "Schulferien importieren", importing: "Laden…", apply: "Schließungen auf meine Tage anwenden",
    applied: "Schulschließungstage markiert", preview: "Zeiträume gefunden", publicNote: "Italien: Regionale Schulferien sind noch nicht in der offenen API. An Feiertagen ist keine Betreuung nötig, daher wird nichts automatisch markiert: Ferien bitte manuell in der Tabelle ergänzen. Beim Anwenden werden frühere Markierungen auf Feiertagen entfernt.",
    vacation: "Urlaubsanspruch", annual: "Urlaubstage pro Jahr", carry: "Übertrag aus dem Vorjahr",
    save: "Einstellungen speichern", saved: "Einstellungen gespeichert", germany: "Deutschland", italy: "Italien",
    calHint: "Importiert laufendes und nächstes Jahr und markiert schulfreie Tage (Mo–Fr) für dieses Kind. Andere Daten dieser Tage bleiben erhalten." },
};

function ChildCard({ idx, child, lang, onChange, onApply }: {
  idx: 1 | 2; child: ChildSettings; lang: Lang;
  onChange: (c: ChildSettings) => void;
  onApply: (idx: 1 | 2, closed: string[], publicDays: string[]) => Promise<number>;
}) {
  const t = L[lang];
  const [regions, setRegions] = useState<Subdivision[]>([]);
  const [periods, setPeriods] = useState<SchoolHoliday[] | null>(null);
  const [kind, setKind] = useState<"school" | "public" | null>(null);
  const [publicHolidays, setPublicHolidays] = useState<SchoolHoliday[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const age = ageFromBirthDate(child.birthDate);

  useEffect(() => {
    fetchSubdivisions(child.country, lang).then(setRegions).catch(() => setRegions([]));
  }, [child.country, lang]);

  async function loadCalendar() {
    setBusy(true); setMsg(null);
    try {
      const year = new Date().getFullYear();
      const { items, kind, publicHolidays } = await fetchSchoolCalendar(child.country, child.region, year, year + 1, lang);
      setPeriods(items); setKind(kind); setPublicHolidays(publicHolidays);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    } finally { setBusy(false); }
  }

  async function apply() {
    if (!periods) return;
    setBusy(true);
    try {
      const { closed, publicDays } = splitHolidayDates(kind === "school" ? periods : [], publicHolidays);
      const n = await onApply(idx, closed, publicDays);
      setMsg(`${n} ${t.applied} ✓`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    } finally { setBusy(false); }
  }

  const input = "w-full border border-slate-300 rounded-xl px-3 py-2 text-sm";
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <h3 className="font-semibold">{t.child} {idx}{child.name ? ` · ${child.name}` : ""}{age !== null ? ` · ${age} ${t.age}` : ""}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs text-slate-500">{t.name}
          <input className={input} value={child.name} onChange={(e) => onChange({ ...child, name: e.target.value })} /></label>
        <label className="text-xs text-slate-500">{t.birth}
          <input type="date" className={input} value={child.birthDate} onChange={(e) => onChange({ ...child, birthDate: e.target.value })} /></label>
        <label className="text-xs text-slate-500 sm:col-span-2">{t.schoolYear}
          <input className={input} placeholder={t.schoolYearPh} value={child.schoolYear}
            onChange={(e) => onChange({ ...child, schoolYear: e.target.value })} /></label>
        <label className="text-xs text-slate-500">{t.country}
          <select className={input} value={child.country}
            onChange={(e) => onChange({ ...child, country: e.target.value as "DE" | "IT", region: "" })}>
            <option value="DE">🇩🇪 {t.germany}</option>
            <option value="IT">🇮🇹 {t.italy}</option>
          </select></label>
        <label className="text-xs text-slate-500">{t.region}
          <select className={input} value={child.region} onChange={(e) => onChange({ ...child, region: e.target.value })}>
            <option value="">—</option>
            {regions.map((r) => <option key={r.code} value={r.code}>{r.name} ({r.code})</option>)}
          </select></label>
      </div>
      <div className="border-t border-slate-100 pt-3 space-y-2">
        <p className="text-xs text-slate-500">{t.calHint}</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={loadCalendar} disabled={busy || !child.region}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50">
            {busy ? t.importing : `📅 ${t.importCal}`}
          </button>
          {periods && periods.length > 0 && (
            <button onClick={apply} disabled={busy}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium disabled:opacity-50">
              {t.apply}
            </button>
          )}
        </div>
        {kind === "public" && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{t.publicNote}</p>}
        {periods && (
          <div className="text-xs text-slate-600 space-y-1 max-h-40 overflow-y-auto">
            <p className="font-medium">{periods.length} {t.preview}:</p>
            {periods.map((p, i) => <p key={i}>{p.startDate} → {p.endDate} · {p.name}</p>)}
          </div>
        )}
        {msg && <p className="text-xs text-emerald-700">{msg}</p>}
      </div>
    </div>
  );
}

export default function Settings({ settings, lang, onSave, onApplyClosures }: {
  settings: UserSettings; lang: Lang;
  onSave: (s: UserSettings) => Promise<string>;
  onApplyClosures: (idx: 1 | 2, closed: string[], publicDays: string[]) => Promise<number>;
}) {
  const t = L[lang];
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(settings), [settings]);
  const input = "w-full border border-slate-300 rounded-xl px-3 py-2 text-sm";

  async function save() {
    setBusy(true);
    try { setMsg(await onSave(draft)); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Error"); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <h2 className="text-xl font-bold text-slate-900">⚙️ {t.title}</h2>
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-semibold">{t.family}</h3>
        <label className="text-xs text-slate-500 block">{t.partner}
          <input className={input} value={draft.partnerName}
            onChange={(e) => setDraft({ ...draft, partnerName: e.target.value })} /></label>
      </div>
      <ChildCard idx={1} child={draft.child1} lang={lang}
        onChange={(c) => setDraft({ ...draft, child1: c })} onApply={onApplyClosures} />
      <ChildCard idx={2} child={draft.child2} lang={lang}
        onChange={(c) => setDraft({ ...draft, child2: c })} onApply={onApplyClosures} />
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-semibold">🏖️ {t.vacation}</h3>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-500">{t.annual}
            <input type="number" min={0} step={0.5} className={input} value={draft.annualVacationDays}
              onChange={(e) => setDraft({ ...draft, annualVacationDays: Number(e.target.value) })} /></label>
          <label className="text-xs text-slate-500">{t.carry}
            <input type="number" min={0} step={0.5} className={input} value={draft.carryoverDays}
              onChange={(e) => setDraft({ ...draft, carryoverDays: Number(e.target.value) })} /></label>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={busy}
          className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold disabled:opacity-50">
          {t.save}
        </button>
        {msg && <span className="text-sm text-emerald-700">{msg}</span>}
      </div>
    </div>
  );
}
