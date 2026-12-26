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
- Nessun test automatizzato nel repo; la verifica Excel sopra è stata fatta
  con uno script usa-e-getta sul workbook reale.
- `xlsx` (SheetJS) 0.18.5 da npm ha vulnerabilità note senza fix su npm:
  valutare il pacchetto ufficiale SheetJS o un parser alternativo.
