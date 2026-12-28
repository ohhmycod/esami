# Esami — Piano universitario

PWA statica (nessun build step) per organizzare esami universitari, appelli, media ponderata, simulazioni e attività. Interfaccia in italiano, dati salvati localmente nel browser (`localStorage`, chiave `esami_app_v1`).

## Pubblicazione su GitHub Pages

La cartella `Esami/` è già pronta: tutti i percorsi sono relativi, quindi funziona sia alla radice di un dominio sia in una sottocartella come `https://<tuo-utente>.github.io/<nome-repo>/`.

1. Crea un nuovo repository vuoto su GitHub (nome a scelta, es. `esami`).
2. Carica **tutti i file** dentro `Esami/` direttamente nella root del repository (trascinali o usa «Add file → Upload files»). Includi anche `.nojekyll` e le PNG delle icone.
3. Vai su **Settings → Pages → Build and deployment**: sorgente **Deploy from a branch**, branch `main`, cartella `/ (root)`, poi **Save**.
4. Dopo un paio di minuti l'app è online all'indirizzo `https://<tuo-utente>.github.io/<nome-repo>/`.
5. Su iPhone: apri l'URL in Safari → **Condividi → Aggiungi a Home Screen** per usarla come app. Su HTTPS il service worker abilita anche il funzionamento offline dell'interfaccia.

> Nota: i dati sono legati all'indirizzo (origin) del browser. Cambiando URL o passando da `localhost` a GitHub Pages, i dati locali non migrano automaticamente: usa **Esporta JSON** / **Importa JSON** in fondo alla pagina per trasferirli.

## Avvio locale

```bash
cd Esami && python3 -m http.server 8767
```

Poi apri `http://localhost:8767`. Su iPhone, per installarla come app serve HTTPS (es. GitHub Pages) oppure l'accesso via LAN sulla stessa Wi-Fi.

## Funzioni

- **Aggiungi / modifica esame** (in alto): nome, anno di appartenenza (1°–6° o personalizzato), università, CFU, voto desiderato, voto ottenuto (facoltativo), uno o più appelli con data ed etichetta, note, colore dalla palette o personalizzato. Voti 18–30 sono trattati come /30, valori oltre 30 come /110 (convertiti in /30 per la media); «30 e lode» vale 30.
- **Elenco esami**: raggruppati per anno, riordinabili trascinando la maniglia `⋮⋮` (oppure con i pulsanti ↑/↓ nei dettagli). Ogni riga mostra nome, riquadro CFU, freccia per espandere i dettagli e matita per modificare. Con il voto ottenuto inserito la scheda diventa grigia e l'esame non appare più nel calendario.
- **Calendario**: si apre con uno swipe verso sinistra sull'area esami (o dai pulsanti in alto); swipe verso destra per tornare. Mostra appelli ed eventi colorati, navigazione mensile, «Oggi» e dettaglio del giorno toccando una data.
  - **Lista mensile sotto il calendario**: riporta in ordine cronologico tutti gli appelli e gli eventi del mese visualizzato, con data, titolo, dettagli, pulsante per modificare ed icona per aggiungere la singola data al Calendario Apple.
  - **Eventi personali**: «+ Aggiungi evento» nel calendario (oppure toccando un giorno qualsiasi) permette di inserire appuntamenti, giornate di studio ecc. con titolo, data, ora facoltativa, colore e note. Si possono modificare ed eliminare.
  - **Aggiunta al Calendario Apple (`.ics`)**: il pulsante «Calendario Apple» esporta il mese visualizzato, tutte le date future o tutte le date salvate, scegliendo se includere appelli ed eventi personali e il promemoria il giorno prima. «Apri in Calendario Apple» apre l'importazione nativa di iOS; «Scarica .ics» salva il file. La singola data si esporta anche con l'icona calendario nella lista o nel dettaglio del giorno.
  - **Opzioni** (icona in alto a destra nel calendario): scegliere quali esami mostrare, mostrare gli eventi personali, mostrare le date già trascorse, etichetta = nome + colore / solo colore / solo nome, etichetta dell'appello, legenda, vista compatta a pallini, evidenziazione di oggi.
- **Media ponderata**: `Σ(voto × CFU) / Σ CFU` sugli esami con voto, equivalente /110, progresso CFU, media desiderata pesata sui rimanenti e dettaglio degli esami conteggiati.
- **Simulatore**: righe con voto fittizio, CFU e nome facoltativo; mostra la nuova media, lo scarto rispetto a quella attuale e i nuovi CFU totali. Pulsante «Usa voti desiderati» per proiettare tutti gli esami ancora da sostenere.
- **Cose da fare**: attività con priorità verde (bassa), gialla (media), rossa (alta), nota opzionale, spunta di completamento, modifica e filtri.
- **Link e informazioni**: risorse con titolo, URL cliccabile e note.
- **Backup**: esportazione/importazione JSON in fondo alla pagina.

## Struttura

- `index.html`, `style.css`, `app.js` — app e stato
- `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` — supporto PWA/offline

Dopo una modifica ai file dell'app, aggiornare `CACHE_NAME` in `sw.js` prima di distribuire l'aggiornamento, così le PWA già installate non restano sulla versione precedente.
