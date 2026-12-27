"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { dict, HABIT_KEYS, type Lang } from "@/lib/i18n";
import {
  calcHours,
  emptyDay,

  formatHHMM,
  INITIAL_HOLIDAYS_BASELINE,
  isUncovered,
  type DayEntry,
  type HolidayBalance,
} from "@/lib/types";
import * as XLSX from "xlsx";
import Stats from "@/components/Stats";
import Landing from "@/components/Landing";
import Settings from "@/components/Settings";
import { DEFAULT_SETTINGS, type UserSettings } from "@/lib/settings";
import { dayStats, isoWeekKey } from "@/lib/stats";
import { buildImportPlan, daysTaken, localDate, mergeLoaded, parseHolidaysSheet, vacationUpdate } from "@/lib/logic";
import { buildRawExportRows, buildHolidaysExportRows, buildTemplateRawRows, TEMPLATE_INSTRUCTIONS } from "@/lib/excel";

export default function HomePage() {
  const supabase = createClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState<Lang>("en");
  const t = dict[lang];

  // Auth form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");

  // App navigation state
  const [tab, setTab] = useState<"stats" | "daily" | "grid" | "holidays" | "excel" | "settings">("stats");
  const todayStr = localDate();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [entries, setEntries] = useState<Record<string, DayEntry>>({});
  const [holidays, setHolidays] = useState<HolidayBalance[]>(INITIAL_HOLIDAYS_BASELINE);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [gridYear, setGridYear] = useState<string>(String(new Date().getFullYear()));
  const [gridMonth, setGridMonth] = useState<string>("all");
  const [gridStatus, setGridStatus] = useState<"all" | "working" | "holidays" | "uncovered">("all");
  const [gridSearch, setGridSearch] = useState("");
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  // Edit counter per unsaved date, so a save never clears a newer edit.
  const edits = useRef(new Map<string, number>());

  const syncDirty = () => setDirty(new Set(edits.current.keys()));
  const markDirty = (date: string) => {
    edits.current.set(date, (edits.current.get(date) ?? 0) + 1);
    syncDirty();
  };
  const markSaved = (date: string, version: number | undefined) => {
    if (edits.current.get(date) === version) edits.current.delete(date);
    syncDirty();
  };

  // Nothing of one account may stay around for the next one.
  const resetData = useCallback(() => {
    edits.current.clear();
    setDirty(new Set());
    setEntries({});
    setHolidays(INITIAL_HOLIDAYS_BASELINE);
    setUserSettings(DEFAULT_SETTINGS);
    setSaveMsg(null);
    setLoadState("loading");
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setLoading(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    resetData();
    if (user) loadData(user.id);
    // Keyed on the id: token refreshes must not reload over unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function loadData(userId: string) {
    try {
      // PostgREST caps a single response at 1000 rows by default: page
      // through all entries (a multi-year history is several thousand).
      const rows: any[] = [];
      const PAGE = 1000;
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from("day_entries")
          .select("*")
          .eq("user_id", userId)
          .order("entry_date", { ascending: true })
          .range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        rows.push(...(data ?? []));
        if (!data || data.length < PAGE) break;
      }

      const map: Record<string, DayEntry> = {};
      for (const r of rows) {
        map[r.entry_date] = {
          entry_date: r.entry_date,
          working: r.working,
          user_vac: Number(r.user_vac),
          partner_vac: Number(r.partner_vac),
          child1_school_closed: r.child1_school_closed,
          child2_hort_closed: r.child2_hort_closed,
          child2_school_closed: r.child2_school_closed,
          user_sick_child1: Number(r.user_sick_child1),
          partner_sick_child1: Number(r.partner_sick_child1),
          user_sick_child2: Number(r.user_sick_child2),
          partner_sick_child2: Number(r.partner_sick_child2),
          slots: Array.isArray(r.slots) && r.slots.length === 4 ? r.slots : emptyDay(r.entry_date).slots,
          hrworks_hours: r.hrworks_hours === null ? null : Number(r.hrworks_hours),
          description: r.description ?? "",
          happiness: r.happiness,
          gratitude: Array.isArray(r.gratitude) ? r.gratitude : ["", "", ""],
          journal: r.journal ?? "",
          habits: r.habits ?? {},
        };
      }

      const { data: hols, error: holsError } = await supabase
        .from("holidays_balance")
        .select("*")
        .eq("user_id", userId)
        .order("year", { ascending: true });
      if (holsError) throw new Error(holsError.message);

      const { data: settingsRow, error: settingsError } = await supabase
        .from("user_settings").select("settings").eq("user_id", userId).maybeSingle();
      // A missing table (schema not updated yet) falls back to this device.
      if (settingsError && !["42P01", "PGRST205"].includes(settingsError.code)) throw new Error(settingsError.message);

      setEntries((local) => mergeLoaded(map, local, new Set(edits.current.keys())));
      setHolidays(
        (hols ?? []).map((h) => ({
          year: h.year,
          entitled: Number(h.entitled),
          from_prev_year: Number(h.from_prev_year),
          days_taken: Number(h.days_taken),
          sick_child1: Number(h.sick_child1),
          extra_comp: Number(h.extra_comp),
        }))
      );
      let settings = settingsRow?.settings as UserSettings | undefined;
      try {
        localStorage.removeItem("dayflow-settings"); // old key, shared between accounts
        if (!settings) {
          const local = localStorage.getItem(`dayflow-settings:${userId}`);
          if (local) settings = JSON.parse(local);
        }
      } catch { /* ignore */ }
      setUserSettings({ ...DEFAULT_SETTINGS, ...settings });
      setLoadState("ready");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
      setLoadState("error");
    }
  }

  async function handleGoogleLogin() {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setAuthError(error.message);
  }

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (authMode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
    } else {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) setAuthError(error.message);
      else setAuthError("Check your email to confirm your account.");
    }
  }

  async function handleForgotPassword() {
    setAuthError(null);
    if (!email) return setAuthError(t.enterEmail);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setAuthError(error ? error.message : t.resetSent);
  }

  async function signOutAndForget() {
    try {
      if (user) localStorage.removeItem(`dayflow-settings:${user.id}`);
      localStorage.removeItem("dayflow-settings");
    } catch { /* ignore */ }
    await supabase.auth.signOut();
    resetData();
    setEmail("");
    setPassword("");
    setTab("stats");
  }

  async function handleLogout() {
    if (edits.current.size > 0 && !window.confirm(t.leaveUnsaved)) return;
    await signOutAndForget();
  }

  async function handleDeleteAccount() {
    if (window.prompt(t.deleteConfirm) !== "DELETE") return;
    const { error } = await supabase.rpc("delete_own_account");
    if (error) return setSaveMsg(`Error: ${error.message}`);
    await signOutAndForget();
  }

  useEffect(() => {
    if (dirty.size === 0) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // The form shows the stored balance of this year, so saving it changes nothing by itself.
  const formSettings = useMemo(() => {
    const balance = holidays.find((h) => h.year === new Date().getFullYear());
    return balance
      ? { ...userSettings, annualVacationDays: balance.entitled, carryoverDays: balance.from_prev_year }
      : userSettings;
  }, [userSettings, holidays]);

  const currentDay: DayEntry = entries[selectedDate] ?? emptyDay(selectedDate);
  const totalHours = calcHours(currentDay.slots);
  const extraHours = Math.round(dayStats(currentDay).extra * 100) / 100;
  const diffHr =
    currentDay.hrworks_hours === null
      ? null
      : Math.round((currentDay.hrworks_hours - totalHours) * 100) / 100;

  function updateEntry(date: string, patch: Partial<DayEntry>) {
    markDirty(date);
    setEntries((prev) => ({
      ...prev,
      [date]: { ...(prev[date] ?? emptyDay(date)), ...patch },
    }));
  }

  const updateCurrentDay = (patch: Partial<DayEntry>) => updateEntry(selectedDate, patch);

  async function saveDay(day: DayEntry) {
    if (!user) return;
    const version = edits.current.get(day.entry_date);
    const { error } = await supabase
      .from("day_entries")
      .upsert({ user_id: user.id, ...day, updated_at: new Date().toISOString() }, { onConflict: "user_id,entry_date" });
    if (error) {
      setSaveMsg(`Error: ${error.message}`);
    } else {
      markSaved(day.entry_date, version);
      setSaveMsg(t.saved);
      setTimeout(() => setSaveMsg(null), 2500);
    }
  }

  async function saveAll() {
    for (const date of Array.from(edits.current.keys())) if (entries[date]) await saveDay(entries[date]);
  }

  async function saveSettings(next: UserSettings): Promise<string> {
    if (!user) return "Not signed in";
    const year = new Date().getFullYear();
    const balance = vacationUpdate(formSettings, next, holidays.find((h) => h.year === year), year);
    setUserSettings(next);
    try { localStorage.setItem(`dayflow-settings:${user.id}`, JSON.stringify(next)); } catch { /* ignore */ }
    const { error } = await supabase.from("user_settings").upsert(
      { user_id: user.id, settings: next, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
    if (balance) {
      const { error: balanceError } = await supabase
        .from("holidays_balance")
        .upsert({ user_id: user.id, ...balance }, { onConflict: "user_id,year" });
      if (balanceError) return `Error: ${balanceError.message}`;
      setHolidays((prev) => [...prev.filter((h) => h.year !== year), balance].sort((a, b) => a.year - b.year));
    }
    if (error) {
      return "Saved on this device only — run the user_settings SQL in Supabase to sync everywhere.";
    }
    return "Settings saved ✓";
  }

  async function applySchoolClosures(childIdx: 1 | 2, closed: string[], publicDays: string[]): Promise<number> {
    if (!user) throw new Error("Not signed in");
    const field = childIdx === 1 ? "child1_school_closed" : "child2_school_closed";
    const changed = [
      ...closed.map((date) => ({ ...(entries[date] ?? emptyDay(date)), [field]: true })),
      // Earlier imports also flagged public holidays: take those flags back.
      ...publicDays.filter((date) => entries[date]?.[field]).map((date) => ({ ...entries[date], [field]: false })),
    ];
    const versions = new Map(edits.current);
    for (let i = 0; i < changed.length; i += 250) {
      const { error } = await supabase.from("day_entries").upsert(
        changed.slice(i, i + 250).map((d) => ({ user_id: user.id, ...d, updated_at: new Date().toISOString() })),
        { onConflict: "user_id,entry_date" }
      );
      if (error) throw new Error(error.message);
    }
    for (const d of changed) markSaved(d.entry_date, versions.get(d.entry_date));
    setEntries((prev) => {
      const next = { ...prev };
      for (const d of changed) next[d.entry_date] = { ...(next[d.entry_date] ?? d), [field]: d[field] };
      return next;
    });
    return closed.length;
  }

  async function handleExcelImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { cellDates: true });
    const rawSheet = wb.Sheets["Raw"];
    if (!rawSheet) {
      alert("Sheet 'Raw' not found in workbook.");
      return;
    }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(rawSheet, {
      header: 1,
      defval: "",
    });
    const plan = buildImportPlan(rows, entries);
    const holidaySheet = wb.Sheets["Holidays Count"];
    const balances = holidaySheet
      ? parseHolidaysSheet(XLSX.utils.sheet_to_json<unknown[]>(holidaySheet, { header: 1, defval: "" }))
      : [];
    if (plan.days.length === 0 && balances.length === 0) {
      alert("No dated rows found in the 'Raw' sheet (header row not recognized).");
      return;
    }
    const summary = t.importConfirm
      .replace("{added}", String(plan.added))
      .replace("{updated}", String(plan.updated))
      .replace("{years}", balances.map((b) => b.year).join(", ") || "—");
    if (!window.confirm(summary)) return;
    const versions = new Map(edits.current);
    let imported = 0;
    for (let i = 0; i < plan.days.length; i += 250) {
      const chunk = plan.days.slice(i, i + 250);
      const { error } = await supabase
        .from("day_entries")
        .upsert(chunk.map((d) => ({ user_id: user.id, ...d })), { onConflict: "user_id,entry_date" });
      if (error) {
        setSaveMsg(`Import stopped after ${imported} rows: ${error.message}`);
        await loadData(user.id);
        return;
      }
      for (const d of chunk) markSaved(d.entry_date, versions.get(d.entry_date));
      imported += chunk.length;
    }
    if (balances.length > 0) {
      const { error } = await supabase
        .from("holidays_balance")
        .upsert(balances.map((b) => ({ user_id: user.id, ...b })), { onConflict: "user_id,year" });
      if (error) {
        setSaveMsg(`Days imported, holiday balances failed: ${error.message}`);
        await loadData(user.id);
        return;
      }
    }
    await loadData(user.id);
    setSaveMsg(`Imported ${imported} rows`);
  }

  function handleTemplateDownload() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(TEMPLATE_INSTRUCTIONS), "Instructions");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildTemplateRawRows()), "Raw");
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([["Year", "Entitled", "From Prev Year", "Total Entitled", "Days Taken", "Sick (Child 1)", "Extra Comp", "Remaining"]]),
      "Holidays Count"
    );
    XLSX.writeFile(wb, "dayflow_template.xlsx");
  }

  function handleExcelExport() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(buildRawExportRows(Object.values(entries))),
      "Raw"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(buildHolidaysExportRows(balances)),
      "Holidays Count"
    );
    XLSX.writeFile(wb, "time_plan_dayflow_export.xlsx");
  }

  function shiftSelectedDate(days: number) {
    const d = new Date(selectedDate + "T12:00:00");
    d.setDate(d.getDate() + days);
    setSelectedDate(localDate(d));
  }

  const allEntries = Object.values(entries).sort((a, b) =>
    b.entry_date.localeCompare(a.entry_date)
  );
  const gridYears = Array.from(
    new Set(allEntries.map((d) => d.entry_date.slice(0, 4)))
  ).sort().reverse();
  const filteredEntries = allEntries.filter((d) => {
    if (gridYear !== "all" && d.entry_date.slice(0, 4) !== gridYear) return false;
    if (gridMonth !== "all" && d.entry_date.slice(5, 7) !== gridMonth) return false;
    if (gridStatus === "working" && !d.working) return false;
    if (gridStatus === "holidays" && !(d.user_vac > 0 || d.partner_vac > 0)) return false;
    if (gridStatus === "uncovered" && !isUncovered(d)) return false;
    if (
      gridSearch &&
      !d.description.toLowerCase().includes(gridSearch.toLowerCase())
    )
      return false;
    return true;
  });
  const gridTotals = filteredEntries.reduce(
    (acc, d) => {
      const s = dayStats(d);
      acc.hours += s.hours;
      acc.extra += s.extra;
      acc.hrworks += d.hrworks_hours ?? 0;
      acc.uncovered += isUncovered(d) ? 1 : 0;
      return acc;
    },
    { hours: 0, extra: 0, hrworks: 0, uncovered: 0 }
  );

  const balances = holidays.map((h) => ({ ...h, days_taken: daysTaken(h, allEntries) }));

  if (!isSupabaseConfigured) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-slate-100">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-3">
          <h1 className="text-2xl font-bold text-slate-900">DayFlow</h1>
          <p className="text-sm text-slate-600">
            Deploy riuscito. Manca ancora la configurazione di Supabase: aggiungi
            <code className="mx-1">NEXT_PUBLIC_SUPABASE_URL</code> e
            <code className="mx-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>
            nelle Environment Variables di Vercel, esegui
            <code className="mx-1">supabase/schema.sql</code> e fai un nuovo deploy.
          </p>
          <p className="text-xs text-slate-500">
            Deployment is live. Supabase configuration is still required before sign-in,
            time tracking and journaling can be used.
          </p>
        </div>
      </main>
    );
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>;
  }

  if (!user) {
    return (
      <Landing lang={lang} setLang={setLang}>
        <div className="space-y-5">

          <div className="space-y-2">
            <h2 className="text-lg font-semibold">{t.loginTitle}</h2>
            <p className="text-sm text-slate-500">{t.loginDesc}</p>
          </div>

          <button
            onClick={handleGoogleLogin}
            className="w-full py-2.5 px-4 border border-slate-300 rounded-xl font-medium text-sm hover:bg-slate-50 flex items-center justify-center gap-2"
          >
            <span>G</span>
            <span>{t.googleBtn}</span>
          </button>

          <div className="relative text-center text-xs text-slate-400">
            <span className="bg-white px-2">or</span>
            <div className="border-t border-slate-200 -mt-2" />
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-3">
            <input
              type="email"
              required
              placeholder={t.email}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              placeholder={t.password}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
            {authError && <p className="text-xs text-rose-600">{authError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700"
            >
              {authMode === "signin" ? t.signIn : t.signUp}
            </button>
          </form>

          {authMode === "signin" && (
            <button onClick={handleForgotPassword} className="w-full text-xs text-slate-500 hover:underline">
              {t.forgot}
            </button>
          )}

          <button
            onClick={() => setAuthMode(authMode === "signin" ? "signup" : "signin")}
            className="w-full text-xs text-indigo-600 hover:underline"
          >
            {authMode === "signin" ? t.signUp : t.signIn}
          </button>
        </div>
      </Landing>
    );
  }

  if (loadState !== "ready") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4 text-center text-slate-600">
        {loadState === "loading" ? (
          "Loading..."
        ) : (
          <>
            <p role="alert" className="max-w-md">{t.loadFailed} ({loadError})</p>
            <button onClick={() => { setLoadState("loading"); loadData(user.id); }} className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm">
              {t.retry}
            </button>
            <button onClick={handleLogout} className="text-sm underline">{t.logout}</button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 shadow-lg shadow-indigo-950/10">
        <div className="bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-600 text-white">
          <div className="max-w-7xl mx-auto px-4 pt-3 pb-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 shrink-0 rounded-xl bg-white text-indigo-700 font-black flex items-center justify-center text-lg shadow">D</span>
              <div className="min-w-0 leading-tight">
                <h1 className="font-bold tracking-tight truncate">{t.appName}</h1>
                <p className="text-[11px] text-indigo-200 truncate hidden sm:block">{user.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex bg-white/15 rounded-lg p-0.5">
                {(["en", "it", "de"] as Lang[]).map((l) => (
                  <button
                    key={l}
                    onClick={() => setLang(l)}
                    className={`px-2 py-1 text-[11px] rounded-md uppercase font-semibold transition ${
                      lang === l ? "bg-white text-indigo-700 shadow" : "text-indigo-100 hover:bg-white/15"
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <button
                onClick={handleLogout}
                title={t.logout}
                aria-label={t.logout}
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-sm transition"
              >
                ⏻
              </button>
            </div>
          </div>
          <nav className="max-w-7xl mx-auto px-2 sm:px-4 pb-2.5">
            <div className="grid grid-cols-6 gap-1 bg-black/20 rounded-2xl p-1">
              {([
                ["stats", "📊", t.tabStats],
                ["daily", "📅", t.tabDaily],
                ["grid", "▦", t.tabGrid.replace(/ \(Raw\)$/, "")],
                ["holidays", "🏖️", t.tabHolidays],
                ["excel", "📗", "Excel"],
                ["settings", "⚙️", t.tabSettings],
              ] as const).map(([k, icon, label]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1 py-1.5 sm:py-2 rounded-xl text-[10px] sm:text-sm font-semibold leading-none transition ${
                    tab === k
                      ? "bg-white text-indigo-700 shadow"
                      : "text-indigo-100 hover:bg-white/15"
                  }`}
                >
                  <span className="text-base sm:text-sm leading-none">{icon}</span>
                  <span className="truncate max-w-full">{label}</span>
                </button>
              ))}
            </div>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 space-y-4">
        {saveMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-2 rounded-xl text-sm">
            {saveMsg}
          </div>
        )}

        {dirty.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 text-amber-800 px-4 py-2 rounded-xl text-sm">
            <span>{t.unsaved}: {Array.from(dirty).sort().join(", ")}</span>
            <button onClick={saveAll} className="px-3 py-1 rounded-lg bg-amber-600 text-white font-medium">{t.saveAll}</button>
          </div>
        )}

        {tab === "stats" && <Stats entries={allEntries} lang={lang} />}

        {tab === "daily" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => shiftSelectedDate(-1)}
                    aria-label={t.prevDay}
                    title={t.prevDay}
                    className="px-2.5 py-1.5 text-sm bg-slate-100 rounded-lg hover:bg-slate-200"
                  >
                    ←
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                    className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                  />
                  <button
                    onClick={() => shiftSelectedDate(1)}
                    aria-label={t.nextDay}
                    title={t.nextDay}
                    className="px-2.5 py-1.5 text-sm bg-slate-100 rounded-lg hover:bg-slate-200"
                  >
                    →
                  </button>
                  <button
                    onClick={() => setSelectedDate(todayStr)}
                    className="px-3 py-1.5 text-xs bg-slate-100 rounded-lg hover:bg-slate-200"
                  >
                    {t.today}
                  </button>
                </div>
                <button
                  onClick={() => saveDay(currentDay)}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700"
                >
                  {t.saveDay}
                </button>
              </div>

              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h2 className="font-semibold text-sm">{t.timeSlots}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[t.morning, t.midday, t.afternoon, t.evening].map((label, idx) => (
                    <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <div className="text-xs font-medium text-slate-600 mb-2">{label}</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={currentDay.slots[idx]?.start || ""}
                          onChange={(e) => {
                            const next = [...currentDay.slots];
                            next[idx] = { ...next[idx], start: e.target.value };
                            updateCurrentDay({ slots: next });
                          }}
                          className="border border-slate-300 rounded-lg px-2 py-1 text-sm w-full"
                        />
                        <span className="text-slate-400">–</span>
                        <input
                          type="time"
                          value={currentDay.slots[idx]?.end || ""}
                          onChange={(e) => {
                            const next = [...currentDay.slots];
                            next[idx] = { ...next[idx], end: e.target.value };
                            updateCurrentDay({ slots: next });
                          }}
                          className="border border-slate-300 rounded-lg px-2 py-1 text-sm w-full"
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="p-3 bg-slate-50 rounded-xl">
                    <div className="text-xs text-slate-500">{t.total}</div>
                    <div className="text-lg font-bold">{formatHHMM(totalHours)} ({totalHours}h)</div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl">
                    <div className="text-xs text-slate-500">{t.extra}</div>
                    <div className={`text-lg font-bold ${extraHours < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                      {extraHours > 0 ? `+${extraHours}` : extraHours}h
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl">
                    <label className="text-xs text-slate-500 block">{t.hrworks}</label>
                    <input
                      type="number"
                      step="0.25"
                      value={currentDay.hrworks_hours ?? ""}
                      onChange={(e) =>
                        updateCurrentDay({ hrworks_hours: e.target.value === "" ? null : Number(e.target.value) })
                      }
                      className="border border-slate-300 rounded-lg px-2 py-1 text-sm w-full mt-0.5"
                    />
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl">
                    <div className="text-xs text-slate-500">{t.diff}</div>
                    <div className="text-lg font-bold">{diffHr === null ? "—" : `${diffHr}h`}</div>
                  </div>
                </div>
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-sm">{t.familyLeaves}</h2>
                  {isUncovered(currentDay) && (
                    <span className="text-xs px-2 py-1 rounded-full bg-rose-100 text-rose-700 font-semibold">
                      {t.uncovered}!
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border">
                    <input
                      type="checkbox"
                      checked={currentDay.working}
                      onChange={(e) => updateCurrentDay({ working: e.target.checked })}
                    />
                    {t.workingDay}
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border">
                    {t.userVac}
                    <select
                      value={currentDay.user_vac}
                      onChange={(e) => updateCurrentDay({ user_vac: Number(e.target.value) })}
                      className="border rounded px-1"
                    >
                      <option value={0}>0</option>
                      <option value={0.5}>0.5</option>
                      <option value={1}>1</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border">
                    {userSettings.partnerName ? `${userSettings.partnerName} · ${t.partnerVac}` : t.partnerVac}
                    <select
                      value={currentDay.partner_vac}
                      onChange={(e) => updateCurrentDay({ partner_vac: Number(e.target.value) })}
                      className="border rounded px-1"
                    >
                      <option value={0}>0</option>
                      <option value={0.5}>0.5</option>
                      <option value={1}>1</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border">
                    <input
                      type="checkbox"
                      checked={currentDay.child1_school_closed}
                      onChange={(e) => updateCurrentDay({ child1_school_closed: e.target.checked })}
                    />
                    {userSettings.child1.name ? `${userSettings.child1.name} · ${t.child1Closed}` : t.child1Closed}
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border">
                    <input
                      type="checkbox"
                      checked={currentDay.child2_hort_closed}
                      onChange={(e) => updateCurrentDay({ child2_hort_closed: e.target.checked })}
                    />
                    {t.hortClosed}
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border">
                    <input
                      type="checkbox"
                      checked={currentDay.child2_school_closed}
                      onChange={(e) => updateCurrentDay({ child2_school_closed: e.target.checked })}
                    />
                    {userSettings.child2.name ? `${userSettings.child2.name} · ${t.child2Closed}` : t.child2Closed}
                  </label>
                  {(
                    [
                      ["user_sick_child1", t.sickUserChild1],
                      ["partner_sick_child1", t.sickPartnerChild1],
                      ["user_sick_child2", t.sickUserChild2],
                      ["partner_sick_child2", t.sickPartnerChild2],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 rounded-lg border"
                    >
                      {label}
                      <select
                        value={currentDay[key]}
                        onChange={(e) =>
                          updateCurrentDay({ [key]: Number(e.target.value) })
                        }
                        className="border rounded px-1"
                      >
                        <option value={0}>0</option>
                        <option value={0.5}>0.5</option>
                        <option value={1}>1</option>
                      </select>
                    </label>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder={t.notes}
                  value={currentDay.description}
                  onChange={(e) => updateCurrentDay({ description: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </section>
            </div>

            <div className="space-y-4">
              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <h2 className="font-semibold text-sm">{t.happiness}</h2>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => updateCurrentDay({ happiness: n })}
                      className={`w-10 h-10 rounded-xl border text-lg ${
                        currentDay.happiness === n
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      {["😞", "😕", "😐", "🙂", "😄"][n - 1]}
                    </button>
                  ))}
                </div>
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <h2 className="font-semibold text-sm">{t.habits}</h2>
                <div className="space-y-1.5">
                  {HABIT_KEYS.map((h) => (
                    <label key={h} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={Boolean(currentDay.habits[h])}
                        onChange={(e) =>
                          updateCurrentDay({ habits: { ...currentDay.habits, [h]: e.target.checked } })
                        }
                      />
                      <span>{h}</span>
                    </label>
                  ))}
                </div>
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <h2 className="font-semibold text-sm">{t.gratitude}</h2>
                {[0, 1, 2].map((i) => (
                  <input
                    key={i}
                    type="text"
                    placeholder={`${i + 1}.`}
                    value={currentDay.gratitude[i] || ""}
                    onChange={(e) => {
                      const next = [...(currentDay.gratitude || ["", "", ""])];
                      next[i] = e.target.value;
                      updateCurrentDay({ gratitude: next });
                    }}
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                  />
                ))}
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <h2 className="font-semibold text-sm">{t.journal}</h2>
                <textarea
                  rows={5}
                  value={currentDay.journal}
                  onChange={(e) => updateCurrentDay({ journal: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </section>
            </div>
          </div>
        )}

        {tab === "grid" && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-1.5">
                {t.filterYear}
                <select
                  value={gridYear}
                  onChange={(e) => setGridYear(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2 py-1"
                >
                  <option value="all">{t.filterAll}</option>
                  {gridYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                {t.filterMonth}
                <select
                  value={gridMonth}
                  onChange={(e) => setGridMonth(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2 py-1"
                >
                  <option value="all">{t.filterAll}</option>
                  {Array.from({ length: 12 }, (_, i) =>
                    String(i + 1).padStart(2, "0")
                  ).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <select
                value={gridStatus}
                onChange={(e) =>
                  setGridStatus(e.target.value as typeof gridStatus)
                }
                className="border border-slate-300 rounded-lg px-2 py-1"
              >
                <option value="all">{t.filterAll}</option>
                <option value="working">{t.filterWorking}</option>
                <option value="holidays">{t.filterHolidays}</option>
                <option value="uncovered">{t.uncovered}</option>
              </select>
              <input
                type="search"
                placeholder={t.search}
                value={gridSearch}
                onChange={(e) => setGridSearch(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-1 flex-1 min-w-[160px]"
              />
              <span className="text-xs text-slate-500">
                {filteredEntries.length} · {formatHHMM(gridTotals.hours)}h ·{" "}
                {t.extra} {Math.round(gridTotals.extra * 100) / 100}h ·{" "}
                {t.uncovered}: {gridTotals.uncovered}
              </span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 overflow-auto max-h-[75vh]">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-600 sticky top-0 z-10">
                  <tr>
                    <th className="p-2 border-b">↗</th>
                    <th className="p-2 border-b text-left sticky left-0 bg-slate-100">
                      Date
                    </th>
                    <th className="p-2 border-b">DOW</th>
                    <th className="p-2 border-b">KW</th>
                    <th className="p-2 border-b">Work</th>
                    <th className="p-2 border-b">My Vac</th>
                    <th className="p-2 border-b">Partner Vac</th>
                    <th className="p-2 border-b">Sc. Child 1</th>
                    <th className="p-2 border-b">Hort Child 2</th>
                    <th className="p-2 border-b">Sc. Child 2</th>
                    <th className="p-2 border-b">Sick U/P·1/2</th>
                    <th className="p-2 border-b">{t.uncovered}</th>
                    <th className="p-2 border-b">S1</th>
                    <th className="p-2 border-b">S2</th>
                    <th className="p-2 border-b">S3</th>
                    <th className="p-2 border-b">S4</th>
                    <th className="p-2 border-b text-left">{t.notes}</th>
                    <th className="p-2 border-b">{t.total}</th>
                    <th className="p-2 border-b">In Num</th>
                    <th className="p-2 border-b">{t.extra}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((d) => {
                    const hrs = calcHours(d.slots);
                                        const date = new Date(d.entry_date + "T12:00:00");
                    const dow = date.getDay();
                    const kw = Number(isoWeekKey(d.entry_date).slice(-2));
                    return (
                      <tr
                        key={d.entry_date}
                        className={`border-b hover:bg-indigo-50/40 ${
                          dow === 0 || dow === 6 ? "bg-slate-50 text-slate-500" : ""
                        }`}
                      >
                        <td className="p-2 text-center">
                          <button
                            className="text-indigo-600 hover:underline"
                            onClick={() => {
                              setSelectedDate(d.entry_date);
                              setTab("daily");
                            }}
                          >
                            ↗
                          </button>
                        </td>
                        <td className="p-2 font-mono sticky left-0 bg-white">
                          {d.entry_date}
                        </td>
                        <td className="p-2 text-center">{dow}</td>
                        <td className="p-2 text-center">{kw}</td>
                        <td className="p-2 text-center">
                          <input
                            type="checkbox"
                            checked={d.working}
                            onChange={(e) => {
                              const next = { ...d, working: e.target.checked };
                              updateEntry(d.entry_date, { working: e.target.checked });
                              saveDay(next);
                            }}
                          />
                        </td>
                        {(["user_vac", "partner_vac"] as const).map((key) => (
                          <td key={key} className="p-2 text-center">
                            <select
                              value={d[key]}
                              onChange={(e) => {
                                const value = Number(e.target.value);
                                updateEntry(d.entry_date, { [key]: value });
                                saveDay({ ...d, [key]: value });
                              }}
                              className="border rounded px-1"
                            >
                              <option value={0}>0</option>
                              <option value={0.5}>0.5</option>
                              <option value={1}>1</option>
                            </select>
                          </td>
                        ))}
                        {(["child1_school_closed", "child2_hort_closed", "child2_school_closed"] as const).map((key) => (
                          <td key={key} className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={d[key]}
                              onChange={(e) => {
                                updateEntry(d.entry_date, { [key]: e.target.checked });
                                saveDay({ ...d, [key]: e.target.checked });
                              }}
                            />
                          </td>
                        ))}
                        <td className="p-2 text-center whitespace-nowrap">
                          {(["user_sick_child1", "partner_sick_child1", "user_sick_child2", "partner_sick_child2"] as const).map((key) => (
                            <select
                              key={key}
                              title={key}
                              value={d[key]}
                              onChange={(e) => {
                                const value = Number(e.target.value);
                                updateEntry(d.entry_date, { [key]: value });
                                saveDay({ ...d, [key]: value });
                              }}
                              className="border rounded px-0.5 mx-0.5 text-[11px]"
                            >
                              <option value={0}>0</option>
                              <option value={0.5}>.5</option>
                              <option value={1}>1</option>
                            </select>
                          ))}
                        </td>
                        <td className="p-2 text-center text-rose-600 font-bold">
                          {isUncovered(d) ? "!" : ""}
                        </td>
                        {d.slots.map((slot, idx) => (
                          <td key={idx} className="p-1 text-center whitespace-nowrap">
                            {(["start", "end"] as const).map((part) => (
                              <input
                                key={part}
                                type="time"
                                value={slot[part]}
                                onChange={(e) => {
                                  const slots = d.slots.map((sl, i) =>
                                    i === idx ? { ...sl, [part]: e.target.value } : sl
                                  );
                                  updateEntry(d.entry_date, { slots });
                                }}
                                onBlur={(e) => {
                                  const slots = d.slots.map((sl, i) =>
                                    i === idx ? { ...sl, [part]: e.target.value } : sl
                                  );
                                  saveDay({ ...d, slots });
                                }}
                                className="w-[74px] border border-transparent hover:border-slate-300 focus:border-indigo-400 rounded px-0.5 py-0.5 font-mono text-[11px] bg-transparent"
                              />
                            ))}
                          </td>
                        ))}
                        <td className="p-2 min-w-[180px]">
                          <input
                            type="text"
                            value={d.description}
                            onChange={(e) =>
                              updateEntry(d.entry_date, {
                                description: e.target.value,
                              })
                            }
                            onBlur={(e) =>
                              saveDay({ ...d, description: e.target.value })
                            }
                            className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-indigo-400 rounded px-1 py-0.5"
                          />
                        </td>
                        <td className="p-2 text-center font-semibold">
                          {formatHHMM(hrs)}
                        </td>
                        <td className="p-2 text-center">{hrs}</td>
                        <td className="p-2 text-center">
                          {Math.round(dayStats(d).extra * 100) / 100}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-100 font-semibold sticky bottom-0">
                  <tr>
                    <td className="p-2" colSpan={11}>
                      {filteredEntries.length}
                    </td>
                    <td className="p-2 text-center text-rose-600">
                      {gridTotals.uncovered || ""}
                    </td>
                    <td className="p-2" colSpan={5}></td>
                    <td className="p-2 text-center">
                      {formatHHMM(gridTotals.hours)}
                    </td>
                    <td className="p-2 text-center">
                      {Math.round(gridTotals.hours * 100) / 100}
                    </td>
                    <td className="p-2 text-center">
                      {Math.round(gridTotals.extra * 100) / 100}
                    </td>
                    <td className="p-2 text-center">
                      {Math.round(gridTotals.hrworks * 100) / 100}
                    </td>
                    <td className="p-2 text-center">
                      {Math.round((gridTotals.hrworks - gridTotals.hours) * 100) /
                        100}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {tab === "holidays" && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="p-3 text-left">{t.year}</th>
                  <th className="p-3 text-right">{t.entitled}</th>
                  <th className="p-3 text-right">{t.fromPrev}</th>
                  <th className="p-3 text-right">{t.totalEntitled}</th>
                  <th className="p-3 text-right">{t.taken}</th>
                  <th className="p-3 text-right">{t.sickChild1}</th>
                  <th className="p-3 text-right">{t.extraComp}</th>
                  <th className="p-3 text-right">{t.remaining}</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((h) => {
                  const rem = Math.round((h.entitled + h.from_prev_year - h.days_taken) * 10) / 10;
                  return (
                    <tr key={h.year} className="border-t">
                      <td className="p-3 font-medium">{h.year}</td>
                      <td className="p-3 text-right">{h.entitled}</td>
                      <td className="p-3 text-right">{h.from_prev_year}</td>
                      <td className="p-3 text-right">
                        {Math.round((h.entitled + h.from_prev_year) * 10) / 10}
                      </td>
                      <td className="p-3 text-right">{h.days_taken}</td>
                      <td className="p-3 text-right">{h.sick_child1}</td>
                      <td className="p-3 text-right">{h.extra_comp}</td>
                      <td className="p-3 text-right font-bold text-indigo-600">{rem}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === "settings" && (
          <div className="space-y-4">
            <Settings settings={formSettings} lang={lang} onSave={saveSettings} onApplyClosures={applySchoolClosures} />
            <div className="bg-white rounded-2xl border border-rose-200 p-4 max-w-3xl space-y-2">
              <h3 className="font-semibold text-rose-700">{t.deleteAccount}</h3>
              <p className="text-sm text-slate-500">{t.deleteHint}</p>
              <button onClick={handleDeleteAccount} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-medium">
                {t.deleteAccount}
              </button>
              <p className="text-xs"><a href={`/privacy?lang=${lang}`} className="text-indigo-600 underline">{t.privacy}</a></p>
            </div>
          </div>
        )}

        {tab === "excel" && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Excel Sync (.xlsx)</h2>
            <p className="text-sm text-slate-500">
              Import your existing <code>time plan.xlsx</code> (reads the <code>Raw</code> sheet, title row included, and upserts rows to
              Supabase under your user account) or export your current data back to Excel.
            </p>
            <div className="flex flex-wrap gap-3">
              <label className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium cursor-pointer hover:bg-indigo-700">
                {t.importExcel}
                <input type="file" accept=".xlsx,.xls" onChange={handleExcelImport} className="hidden" />
              </label>
              <button
                onClick={handleTemplateDownload}
                className="px-4 py-2 bg-white border border-indigo-300 text-indigo-700 rounded-xl text-sm font-medium hover:bg-indigo-50"
              >
                ⬇ {t.downloadTemplate}
              </button>
              <button
                onClick={handleExcelExport}
                className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700"
              >
                {t.exportExcel}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
