# DayFlow — stato implementazione vs PRD v2.0

Verifica sul codice fornito, sul PRD in `docs/PRD.md` e su un workbook
`time plan.xlsx` reale (foglio `Raw` con riga titolo sopra gli header).
Il file Excel **non** è nel repository: contiene dati personali e va
importato dall'interfaccia dopo il login. Nel repository non ci sono nomi
di persone né dati personali: campi e label sono generici
(utente/partner, figlio 1/2), nessuna baseline ferie hardcoded, e l'import
del workbook legacy legge le colonne familiari per posizione.

## Allineato in questa passata

- **Import Excel corretto**: il codice originale assumeva l'header in riga 1 e
  avrebbe importato 0 righe dal workbook vero. Ora `src/lib/excel.ts` rileva
  la riga header, converte date seriali Excel e orari come frazioni di giorno,
  importa anche i campi malattia figli. Verificato sul workbook reale con
  round-trip export → re-import senza perdita di fasce orarie.
- **Export Excel** con le colonne `Raw` (`Morn-start`, `Aft-start`,
  `Even-start`, …) più `Slot4`, malattia, felicità, gratitudine, diario e
  abitudini, così il re-import è senza perdita; foglio `Holidays Count` con
  intestazioni leggibili.
- **Vista giornaliera**: pulsanti giorno precedente/successivo e controlli
  malattia figli (utente/partner × figlio 1/2), prima presenti solo nel modello.
- **Raw Grid**: filtri anno/mese/stato/ricerca, colonne DOW, KW, chiusure,
  malattia, In Num, Extra, Diff, riga totali, weekend evidenziati, colonna
  data sticky, editing inline di Working, ferie utente/partner, note e HRWorks
  con salvataggio su Supabase.
- **Saldi ferie**: colonne Total Entitled, Sick (Child 1), Extra Comp;
  valori caricati da Supabase, nessun dato personale nel codice.
- Next.js aggiornato 15.1.7 → 15.5.31 (versione con vulnerabilità segnalata),
  errori TypeScript cookie Supabase corretti, schermata di setup se mancano
  le variabili Supabase. Typecheck e build verdi.

## Gap residui rispetto al PRD (v2.1)

- Editing inline delle fasce orarie nella Grid (oggi si modificano dalla
  vista giornaliera con ↗).
- Dark mode: solo tema chiaro, nessun toggle.
- Alcune intestazioni Grid/Excel e i nomi abitudini restano in inglese in
  tutte le lingue.
- Tabella saldi ferie in sola lettura.
- Caricamento di tutte le `day_entries` in una query; una paginazione per
  anno sarebbe più pulita con storici lunghi.
- Test automatici solo sulla logica (`npm test`); nessun test end-to-end nel repo.
- `xlsx` (SheetJS) 0.18.5 da npm ha vulnerabilità note senza fix su npm:
  valutare il pacchetto ufficiale SheetJS o un parser alternativo.

## Correzioni dall'audit del 27/12/2026

- Se il caricamento fallisce, non si può modificare né salvare nulla.
- Modifiche non salvate segnalate, con "Salva tutto" e avviso all'uscita.
- Import Excel: chiede conferma, aggiorna solo le colonne presenti, salta gli
  esempi del template, reimporta il foglio `Holidays Count`.
- Una sola regola per gli straordinari (quella del PRD).
- Ferie prese calcolate dai giorni registrati; il valore salvato resta solo per
  gli anni senza giorni.
- Salvare le impostazioni non sovrascrive più i saldi ferie.
- Vacanze scolastiche: i festivi non richiedono copertura.
- Logout pulisce i dati; recupero password; cancellazione account; privacy e
  Impressum (dati dell'operatore da variabili d'ambiente).
- Numeri di settimana ISO, data locale, redirect dopo il login limitato al sito.
- Lasciate di proposito: colonne HRWorks/Diff non mostrate nella Grid.
