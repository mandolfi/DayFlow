import Link from "next/link";
import { hasLegal, legal } from "@/lib/legal";

const TEXT = {
  en: {
    title: "Privacy",
    sections: [
      ["What is stored", "Your email address (and, with Google sign-in, the basic profile Google sends). The days you log: working times, vacation, days with a sick child, notes, mood, gratitude, habits and journal. Your settings: partner and children's names, birth dates, school and region."],
      ["Why", "Only to show you your own records and statistics. The data is not sold, and the app contains no advertising or analytics."],
      ["Who processes it", "Supabase (login and database), Vercel (hosting), Google (only if you sign in with Google). School calendars are requested from openholidaysapi.org with country, region, years and language; none of your records are sent."],
      ["On your device", "A login cookie and, per account, a copy of your settings. Both are removed when you sign out."],
      ["Your rights", "You can export your days to Excel, correct them in the app and delete your account with all its data under Settings. You can also ask for access or deletion, and complain to a data protection authority."],
    ],
    contact: "Controller",
  },
  it: {
    title: "Privacy",
    sections: [
      ["Cosa viene salvato", "Il tuo indirizzo email (e, con l'accesso Google, il profilo di base inviato da Google). I giorni che registri: orari di lavoro, ferie, giorni di malattia dei figli, note, umore, gratitudine, abitudini e diario. Le impostazioni: nomi di partner e figli, date di nascita, scuola e regione."],
      ["Perché", "Solo per mostrarti i tuoi dati e le tue statistiche. I dati non vengono venduti e l'app non contiene pubblicità né strumenti di analisi."],
      ["Chi li tratta", "Supabase (accesso e database), Vercel (hosting), Google (solo se accedi con Google). I calendari scolastici vengono chiesti a openholidaysapi.org indicando paese, regione, anni e lingua; nessun tuo dato viene inviato."],
      ["Sul tuo dispositivo", "Un cookie di accesso e, per ogni account, una copia delle impostazioni. Entrambi vengono rimossi quando esci."],
      ["I tuoi diritti", "Puoi esportare i giorni in Excel, correggerli nell'app ed eliminare l'account con tutti i dati dalle Impostazioni. Puoi anche chiedere accesso o cancellazione e rivolgerti al Garante."],
    ],
    contact: "Titolare",
  },
  de: {
    title: "Datenschutz",
    sections: [
      ["Was gespeichert wird", "Deine E-Mail-Adresse (bei Google-Anmeldung auch das von Google übermittelte Basisprofil). Deine Einträge: Arbeitszeiten, Urlaub, Kind-krank-Tage, Notizen, Stimmung, Dankbarkeit, Gewohnheiten und Journal. Deine Einstellungen: Namen von Partner und Kindern, Geburtsdaten, Schule und Region."],
      ["Zweck", "Ausschließlich, um dir deine eigenen Daten und Statistiken anzuzeigen. Die Daten werden nicht verkauft; die App enthält weder Werbung noch Analysewerkzeuge."],
      ["Auftragsverarbeiter", "Supabase (Anmeldung und Datenbank), Vercel (Hosting), Google (nur bei Google-Anmeldung). Schulkalender werden bei openholidaysapi.org mit Land, Region, Jahren und Sprache abgefragt; deine Einträge werden nicht übermittelt."],
      ["Auf deinem Gerät", "Ein Anmelde-Cookie und je Konto eine Kopie der Einstellungen. Beides wird beim Abmelden entfernt."],
      ["Deine Rechte", "Du kannst deine Einträge nach Excel exportieren, in der App berichtigen und dein Konto samt Daten in den Einstellungen löschen. Du kannst außerdem Auskunft oder Löschung verlangen und dich bei einer Aufsichtsbehörde beschweren."],
    ],
    contact: "Verantwortlicher",
  },
};

export const metadata = { title: "DayFlow — Privacy" };

export default async function PrivacyPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const t = TEXT[lang === "it" || lang === "de" ? lang : "en"];
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-5">
      <h1 className="text-2xl font-bold">{t.title}</h1>
      {t.sections.map(([head, body]) => (
        <section key={head}>
          <h2 className="font-semibold">{head}</h2>
          <p className="text-sm text-slate-600 mt-1">{body}</p>
        </section>
      ))}
      {hasLegal && (
        <section>
          <h2 className="font-semibold">{t.contact}</h2>
          <p className="text-sm text-slate-600 mt-1 whitespace-pre-line">{`${legal.name}\n${legal.address}\n${legal.email}`}</p>
        </section>
      )}
      <Link href="/" className="text-sm text-indigo-600 underline">DayFlow</Link>
    </main>
  );
}
