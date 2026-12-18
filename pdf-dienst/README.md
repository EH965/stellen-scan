# PDF-Dienst für „Mit KI bewerben“

Wandelt das befüllte Word-Anschreiben in ein PDF um (LibreOffice) und öffnet Stellenanzeigen, die nur per
JavaScript laden, in einem echten Browser (Chromium). Grundlage ist [Gotenberg](https://gotenberg.dev) mit den
üblichen Word-Schriften (Arial, Times New Roman, Georgia, Verdana …, dazu Carlito/Caladea als maßgleicher Ersatz
für Calibri/Cambria).

## Lokal

```
docker build -t stellen-scan-pdf pdf-dienst
docker run --rm -d --name stellen-scan-pdf -p 3001:3000 stellen-scan-pdf
```

In `web/.env.local`: `PDF_DIENST_URL=http://localhost:3001`

## Produktion

Der Dienst braucht etwa 1 GB RAM und eine öffentliche HTTPS-Adresse, die nur die Webseite kennt. Gut geeignet:
Google Cloud Run (Region europe-west3 Frankfurt, skaliert auf 0, zahlt nur bei Nutzung) oder ein kleiner
Hetzner-Server. Gotenberg mit Basic-Auth starten (`--api-enable-basic-auth`, Zugangsdaten über
`GOTENBERG_API_BASIC_AUTH_USERNAME` / `GOTENBERG_API_BASIC_AUTH_PASSWORD`) und in Vercel setzen:

- `PDF_DIENST_URL` – Adresse des Dienstes
- `PDF_DIENST_USER`, `PDF_DIENST_PASSWORT` – dieselben Zugangsdaten

Ohne PDF-Dienst gibt es das Anschreiben nur als Word-Datei, und Anzeigen, die nur per JavaScript laden, müssen
Nutzer selbst einfügen.
