# Hour Meter Log

**App: https://pittalavito.github.io/hour-meter-log/**

Web app (testi in italiano) per registrare a fine giornata le letture dei contaore dei mezzi, stimare gli ultimi giorni del mese ed esportare un CSV.

## Installazione su iPhone

1. Apri il link qui sopra in Safari.
2. Tocca **Condividi**, poi **Aggiungi alla schermata Home**.
3. Usa sempre l'icona sulla schermata Home: funziona anche senza rete.

I dati restano solo sul telefono. Salva ogni tanto un backup dalla sezione **Mezzi**.

## Struttura

| Cartella | Contenuto |
| --- | --- |
| `js/domain/` | Regole: date, numeri, controlli sulle letture, stime, CSV. Nessun accesso a schermo o archivio. |
| `js/data/` | Archivio sul telefono (IndexedDB), backup, dati di esempio. |
| `js/services/` | Foto, lettura del numero dalla foto, salvataggio dei file. |
| `js/ui/` | Una schermata per file, più la scheda della lettura. |
| `js/main.js` | Avvio e collegamento delle parti. |
| `sw.js` | Uso senza rete. |
| `tests/` | Test automatici. |

Per cambiare il modo in cui si legge la foto (OCR o servizio AI) basta modificare `js/services/photo-reader.js`. Oggi in questa versione il numero si scrive a mano.

## Sviluppo

Non servono build né dipendenze, solo Node.js 22 o successivo per i test.

```
npm test                # test automatici
npx http-server . -c-1  # prova in locale
```

A ogni pubblicazione cambia `VERSION` in `sw.js`, altrimenti i telefoni restano sulla versione vecchia. Un file nuovo va aggiunto anche all'elenco `FILES`: un test lo controlla.

I mezzi e i clienti nel codice sono inventati.
