"use client";

import type { ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import { hasLegal } from "@/lib/legal";

const C: Record<Lang, Record<string, string>> = {
  en: {
    badge: "Time tracking · Holidays · Journal — in one flow",
    hero: "Your work hours, overtime and family life. Finally in one place.",
    sub: "DayFlow turns the spreadsheet you have maintained for years into a living dashboard: hours worked, overtime balance, vacation days, school closures and a daily journal — synced, searchable, yours.",
    cta: "Start free", cta2: "See how it works",
    demo: "Example dashboard", demoTotal: "Hours this year", demoExtra: "Overtime", demoVac: "Vacation left",
    f1t: "Overtime, always up to date", f1: "Every slot you log updates your extra-hours balance per week, month and year — the same rule as your Excel, without the pivot tables.",
    f2t: "Family-aware planning", f2: "School and hort closures, partner vacation, sick-child days: DayFlow flags the uncovered days before they surprise you.",
    f3t: "Excel in, Excel out", f3: "Import your existing time plan in one click, keep editing in the app, export back to .xlsx whenever you want. Your data stays yours.",
    f4t: "A journal that takes a minute", f4: "Happiness, habits and three gratitudes a day. Small entries, honest trends over months and years.",
    how: "From spreadsheet to dashboard in three steps",
    s1t: "Sign in", s1: "Google or email. No credit card, no setup wizard.",
    s2t: "Import your Excel", s2: "Drop your time plan file: years of history arrive intact, overnight shifts included.",
    s3t: "See your numbers", s3: "Hours, overtime and vacation balances per week, month and year — instantly.",
    loginTitle: "Ready when you are", loginSub: "Sign in to open your DayFlow. Your data is private, protected by row-level security, and never sold.",
    footer: "DayFlow — built for people who track their time like it matters. Because it does.",
  },
  it: {
    badge: "Time tracking · Ferie · Journal — in un unico flusso",
    hero: "Ore di lavoro, straordinari e vita familiare. Finalmente in un unico posto.",
    sub: "DayFlow trasforma il foglio Excel che aggiorni da anni in una dashboard viva: ore lavorate, saldo straordinari, ferie, chiusure scolastiche e journal quotidiano — sincronizzati, ricercabili, tuoi.",
    cta: "Inizia gratis", cta2: "Come funziona",
    demo: "Dashboard di esempio", demoTotal: "Ore quest'anno", demoExtra: "Straordinari", demoVac: "Ferie residue",
    f1t: "Straordinari sempre aggiornati", f1: "Ogni fascia che registri aggiorna il saldo extra per settimana, mese e anno — la stessa regola del tuo Excel, senza tabelle pivot.",
    f2t: "Pianificazione a misura di famiglia", f2: "Chiusure di scuola e hort, ferie del partner, malattia dei figli: DayFlow segnala i giorni scoperti prima che ti sorprendano.",
    f3t: "Excel dentro, Excel fuori", f3: "Importa il tuo time plan con un clic, continua nell'app, esporta in .xlsx quando vuoi. I dati restano tuoi.",
    f4t: "Un journal da un minuto", f4: "Felicità, abitudini e tre gratitudini al giorno. Piccole voci, trend onesti su mesi e anni.",
    how: "Da foglio Excel a dashboard in tre passi",
    s1t: "Accedi", s1: "Google o email. Niente carta di credito, niente configurazioni.",
    s2t: "Importa il tuo Excel", s2: "Carica il tuo time plan: anni di storia arrivano intatti, turni notturni inclusi.",
    s3t: "Guarda i tuoi numeri", s3: "Ore, straordinari e saldi ferie per settimana, mese e anno — subito.",
    loginTitle: "Quando vuoi, si parte", loginSub: "Accedi per aprire il tuo DayFlow. I tuoi dati sono privati, protetti da row-level security, e non vengono mai venduti.",
    footer: "DayFlow — per chi tiene traccia del proprio tempo come se contasse. Perché conta.",
  },
  de: {
    badge: "Zeiterfassung · Urlaub · Journal — in einem Flow",
    hero: "Arbeitsstunden, Überstunden und Familienleben. Endlich an einem Ort.",
    sub: "DayFlow verwandelt die Tabelle, die du seit Jahren pflegst, in ein lebendiges Dashboard: Arbeitsstunden, Überstundensaldo, Urlaubstage, Schulschließungen und ein tägliches Journal — synchron, durchsuchbar, deins.",
    cta: "Kostenlos starten", cta2: "So funktioniert es",
    demo: "Beispiel-Dashboard", demoTotal: "Stunden dieses Jahr", demoExtra: "Überstunden", demoVac: "Resturlaub",
    f1t: "Überstunden, immer aktuell", f1: "Jeder erfasste Zeitblock aktualisiert dein Extra-Saldo pro Woche, Monat und Jahr — dieselbe Regel wie in deiner Excel-Datei, ohne Pivot-Tabellen.",
    f2t: "Familienfreundliche Planung", f2: "Schul- und Hortschließungen, Urlaub des Partners, Kind-krank-Tage: DayFlow markiert unabgedeckte Tage, bevor sie dich überraschen.",
    f3t: "Excel rein, Excel raus", f3: "Importiere deinen Zeitplan mit einem Klick, arbeite in der App weiter, exportiere jederzeit als .xlsx. Deine Daten bleiben deine.",
    f4t: "Ein Journal in einer Minute", f4: "Zufriedenheit, Gewohnheiten und drei Dankbarkeiten pro Tag. Kleine Einträge, ehrliche Trends über Monate und Jahre.",
    how: "Von der Tabelle zum Dashboard in drei Schritten",
    s1t: "Anmelden", s1: "Google oder E-Mail. Keine Kreditkarte, kein Setup-Assistent.",
    s2t: "Excel importieren", s2: "Lade deinen Zeitplan hoch: Jahre an Historie kommen unversehrt an, Nachtschichten inklusive.",
    s3t: "Zahlen sehen", s3: "Stunden, Überstunden und Urlaubssalden pro Woche, Monat und Jahr — sofort.",
    loginTitle: "Bereit, wenn du es bist", loginSub: "Melde dich an, um dein DayFlow zu öffnen. Deine Daten sind privat, durch Row-Level-Security geschützt und werden nie verkauft.",
    footer: "DayFlow — für Menschen, die ihre Zeit erfassen, als würde sie zählen. Weil sie zählt.",
  },
};

export default function Landing({ lang, setLang, children }: {
  lang: Lang; setLang: (l: Lang) => void; children: ReactNode;
}) {
  const c = C[lang];
  const bars = [62, 78, 70, 88, 74, 52, 40, 58, 92, 84, 76, 66];
  const features = [
    { icon: "⏱️", t: c.f1t, d: c.f1 }, { icon: "👨‍👩‍👧‍👦", t: c.f2t, d: c.f2 },
    { icon: "📊", t: c.f3t, d: c.f3 }, { icon: "🌿", t: c.f4t, d: c.f4 },
  ];
  const steps = [{ t: c.s1t, d: c.s1 }, { t: c.s2t, d: c.s2 }, { t: c.s3t, d: c.s3 }];

  return (
    <main className="min-h-screen bg-slate-950 text-white overflow-x-hidden">
      <div className="absolute inset-x-0 top-0 h-[640px] bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-500 opacity-90" />
      <div className="absolute inset-x-0 top-0 h-[640px] bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.25),transparent_55%)]" />

      <div className="relative max-w-6xl mx-auto px-4">
        <header className="flex items-center justify-between py-5">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-white text-indigo-700 font-black flex items-center justify-center text-lg shadow-lg">D</span>
            <span className="text-xl font-bold tracking-tight">DayFlow</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              {(["en", "it", "de"] as Lang[]).map((l) => (
                <button key={l} onClick={() => setLang(l)}
                  className={`px-2 py-1 text-xs rounded uppercase font-semibold ${lang === l ? "bg-white text-indigo-700" : "bg-white/15 text-white hover:bg-white/25"}`}>
                  {l}
                </button>
              ))}
            </div>
            <a href="#login" className="ml-2 px-4 py-2 rounded-xl bg-white text-indigo-700 text-sm font-semibold shadow-lg hover:bg-indigo-50">{c.cta}</a>
          </div>
        </header>

        <section className="grid lg:grid-cols-2 gap-10 items-center pt-10 pb-16">
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-semibold tracking-wide">{c.badge}</span>
            <h1 className="mt-5 text-4xl md:text-5xl font-black leading-[1.05] tracking-tight">{c.hero}</h1>
            <p className="mt-5 text-lg text-indigo-100 leading-relaxed">{c.sub}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#login" className="px-6 py-3 rounded-2xl bg-white text-indigo-700 font-bold shadow-xl hover:scale-[1.02] transition">{c.cta} →</a>
              <a href="#how" className="px-6 py-3 rounded-2xl bg-white/10 backdrop-blur border border-white/30 font-semibold hover:bg-white/20 transition">{c.cta2}</a>
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-3xl shadow-2xl p-5 rotate-1 hover:rotate-0 transition duration-300">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{c.demo}</p>
            <div className="grid grid-cols-3 gap-3 mt-3">
              <div className="rounded-2xl bg-indigo-600 text-white p-3">
                <p className="text-[11px] text-indigo-200">{c.demoTotal}</p>
                <p className="text-xl font-black">1,842h</p>
              </div>
              <div className="rounded-2xl bg-amber-400 text-amber-950 p-3">
                <p className="text-[11px]">{c.demoExtra}</p>
                <p className="text-xl font-black">+96.5h</p>
              </div>
              <div className="rounded-2xl bg-emerald-500 text-white p-3">
                <p className="text-[11px] text-emerald-100">{c.demoVac}</p>
                <p className="text-xl font-black">12.5</p>
              </div>
            </div>
            <div className="flex items-end gap-1.5 h-32 mt-5">
              {bars.map((h, i) => (
                <div key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-indigo-600 to-violet-400 relative" style={{ height: `${h}%` }}>
                  <div className="absolute bottom-0 w-full bg-amber-400 rounded-t-md" style={{ height: `${18 + (i % 4) * 7}%` }} />
                </div>
              ))}
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-2">
              <span>Jan</span><span>Mar</span><span>May</span><span>Jul</span><span>Sep</span><span>Nov</span>
            </div>
          </div>
        </section>

        <section className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 pb-16">
          {features.map((f) => (
            <div key={f.t} className="bg-white/5 border border-white/10 rounded-3xl p-5 backdrop-blur hover:bg-white/10 transition">
              <div className="text-3xl">{f.icon}</div>
              <h3 className="font-bold mt-3">{f.t}</h3>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">{f.d}</p>
            </div>
          ))}
        </section>

        <section id="how" className="pb-16">
          <h2 className="text-3xl font-black tracking-tight">{c.how}</h2>
          <div className="grid md:grid-cols-3 gap-4 mt-6">
            {steps.map((s, i) => (
              <div key={s.t} className="rounded-3xl border border-white/10 p-5 bg-gradient-to-b from-white/10 to-transparent">
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 font-black flex items-center justify-center">{i + 1}</span>
                <h3 className="font-bold mt-3">{s.t}</h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="login" className="pb-20 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">{c.loginTitle}</h2>
            <p className="mt-4 text-slate-300 leading-relaxed">{c.loginSub}</p>
          </div>
          <div className="bg-white text-slate-900 rounded-3xl shadow-2xl p-6">{children}</div>
        </section>

        <footer className="border-t border-white/10 py-6 text-sm text-slate-400 flex flex-wrap gap-4 justify-between">
          <span>{c.footer}</span>
          <span className="flex gap-4">
            <a href={`/privacy?lang=${lang}`} className="underline">{lang === "de" ? "Datenschutz" : "Privacy"}</a>
            {hasLegal && <a href="/impressum" className="underline">Impressum</a>}
          </span>
        </footer>
      </div>
    </main>
  );
}
