# Stellen-Scan

> **Webseite mit Konten und Abo:** siehe [`web/README.md`](web/README.md) (Next.js, Supabase, Stripe) und
> [`scan/saas.py`](scan/saas.py) (Crawler für viele Nutzer). Design: [`design-system/`](design-system/project/README.md).
> Der folgende Text beschreibt den persönlichen Scan, der unverändert weiterläuft.

Liest alle 3 Tage die Karriereseiten aus der Supabase-Tabelle `companies`, findet neue passende Stellen
im Raum Neubiberg und schickt eine Mail über Resend. Läuft auf GitHub Actions, ohne Laptop.

## Wie es funktioniert

- **Schnittstellen der Bewerbersysteme** (Greenhouse, Personio, Recruitee, Lever, Ashby, SmartRecruiters):
  direkt abgefragt, mit Veröffentlichungsdatum.
- **SAP SuccessFactors** (HENSOLDT, Knorr-Bremse, KraussMaffei …): Suchseite wird direkt gelesen,
  lädt sie per JavaScript, übernimmt der Browser.
- **Workday** (Airbus, ArianeGroup, Testia): Seite im echten Browser öffnen, dann deren interne Such-API.
- **Alle anderen Seiten**: echter Chromium (Playwright) öffnet die Seite, akzeptiert Cookies, scrollt,
  erkennt Stellenlinks. Findet er nichts, folgt er einmal einem Link wie „Stellenangebote“.
- **Arbeitsagentur**: offene Schnittstelle der Jobsuche, Rollen aus `config.py` im Umkreis von Neubiberg,
  ohne Zeitarbeit und private Vermittler. Entdeckt Firmen, die noch nicht in der Liste stehen.

Jede gesehene Stelle landet in `crawler_jobs`. Gemeldet wird nur, was neu ist, zu Titel- und Ortsfilter passt
und (falls ein Datum bekannt ist) höchstens 4 Tage alt ist. Beim ersten Lesen einer Firma werden alle
bestehenden Stellen still gespeichert, damit nicht alles Alte auf einmal gemeldet wird.

## Anpassen

- Filter, Orte, Rollen, Empfänger: `scan/config.py`
- Firmen hinzufügen: Zeile in Supabase `companies` mit `careers_url`. Mehrere URLs mit ` | ` trennen.
  Eine URL mit ` #browser` am Ende wird immer im Browser geöffnet.
- Zustand je Firma steht in `companies.crawler_status` / `crawler_count`.

## Einrichtung (einmalig)

Repository → Settings → Secrets and variables → Actions → New repository secret:

| Name | Wert |
|---|---|
| `SUPABASE_URL` | `https://jjxhtqdkmxaguyrrxdsv.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Supabase → Project Settings → API Keys → `service_role` (secret) |
| `RESEND_API_KEY` | Resend → API Keys → Create API Key (Sending access) |

Danach unter **Actions → Stellen-Scan → Run workflow** einmal von Hand starten.

## Lokal testen

```bash
pip install -r requirements.txt && python -m playwright install chromium
python scan/main.py --dry-run --companies-file companies.json   # ohne Supabase und Mail
```
