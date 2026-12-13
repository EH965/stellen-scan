# Stellen-Scan

Webseite mit Konten und Abo: [`web/README.md`](web/README.md) (Next.js, Supabase, Stripe).
Design: [`design-system/`](design-system/project/README.md).

## Worker (`scan/`)

Läuft auf GitHub Actions, alles in [`scan/saas.py`](scan/saas.py):

| Workflow | Wann | Was |
|---|---|---|
| `start-scan.yml` | beim Klick auf „Stellenscan starten“ | Startscan eines Nutzers: Firmen finden, Karriereseiten lesen (aus dem Speicher, sonst live), Stellen prüfen |
| `crawl.yml` | täglich 15 Uhr UTC | zentraler Abruf aller Karriereseiten im Katalog, einmal für alle Nutzer |
| `saas-run.yml` | täglich 18 Uhr deutscher Zeit | regelmäßige Prüfung und Mail für Abonnenten (nutzt den Abruf vom Nachmittag) |
| `katalog.yml` | nachts 2 Uhr UTC | Katalog ausbauen: Stellenübersichten von Bewerbersystemen aus Common Crawl ([`ats_catalog.py`](scan/ats_catalog.py)) |

Module: `sources.py` (Karriereseiten lesen: Bewerbersysteme, SuccessFactors, Workday, Browser),
`portal_api.py` (große Portale: Stellenliste über die Datenschnittstelle der Seite mit allen Folgeseiten, Phenom,
Blättern über Seitenparameter),
`discover.py` (Karriereseiten finden, Orte umrechnen), `ai.py` (KI: Suchplan je Beruf, Recherche, Prüfung),
`db.py` (Supabase), `mail.py` (Mails), `config.py` (Filter für Vermittler und Zeitarbeit).

## Lokal testen

```bash
pip install -r requirements.txt && python -m playwright install chromium
python scan/saas.py crawl --limit 5        # zentraler Abruf, 5 Seiten
python scan/saas.py katalog --limit 20 --no-collect
```

Der frühere persönliche Scanner (`scan/main.py`, Workflow „Stellen-Scan“) wurde am 2026-12-13 entfernt;
er steht in der Git-Geschichte.
