# Hour Meter Log

Web app (in italiano) per registrare a fine giornata le letture dei contaore dei mezzi, stimare gli ultimi giorni del mese ed esportare un CSV.

- Nessuna build: HTML, CSS e JavaScript semplici. Si pubblica così com'è, per esempio con GitHub Pages.
- Installabile dalla schermata Home, funziona anche senza rete (`sw.js`).
- I dati restano nel telefono (IndexedDB). In questo repository ci sono solo mezzi e clienti inventati.

Per provarla in locale: `npx http-server .` e apri l'indirizzo mostrato.

A ogni modifica pubblicata, cambia il numero di versione `C` in `sw.js`, altrimenti i telefoni restano sulla versione vecchia.
