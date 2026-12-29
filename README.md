# Stellen-Scan

Webseite mit Konten und Abo: [`web/README.md`](web/README.md) (Next.js, Supabase, Stripe).
Design: [`design-system/`](design-system/project/README.md).

## Worker (`scan/`)

Läuft auf GitHub Actions, alles in [`scan/saas.py`](scan/saas.py):

| Workflow | Wann | Was |
|---|---|---|
| `start-scan.yml` | beim Klick auf „Stellenscan starten“ | Startscan eines Nutzers: Firmen finden, Karriereseiten lesen (aus dem Speicher, sonst live), Stellen prüfen |
| `crawl.yml` | täglich 9 Uhr UTC | zentraler Abruf: KI sucht neue Firmen (je Profil einmal pro Woche, 3 Suchen) und fehlende Karriereseiten (10 pro Tag), danach alle Karriereseiten im Katalog lesen, einmal für alle Nutzer |
| `saas-run.yml` | täglich 18 Uhr deutscher Zeit | regelmäßige Prüfung und Mail: Stellen aus dem zentralen Abruf und der Jobbörse, KI prüft nur, ob sie passen (keine Websuche) |
| `katalog.yml` | nachts 2 Uhr UTC | Katalog ausbauen: Stellenübersichten von Bewerbersystemen aus Common Crawl ([`ats_catalog.py`](scan/ats_catalog.py)) |

Module: `sources.py` (Karriereseiten lesen: Bewerbersysteme, SuccessFactors, Workday, Browser),
`portal_api.py` (große Portale: Stellenliste über die Datenschnittstelle der Seite mit allen Folgeseiten, Phenom,
Blättern über Seitenparameter),
`discover.py` (Karriereseiten finden, Orte umrechnen), `ai.py` (KI: Suchplan je Beruf, Recherche, Prüfung),
`db.py` (Supabase), `mail.py` (Mails), `config.py` (Filter für Vermittler und Zeitarbeit).

### Leser ändern: Regressionstest

Ein Leser für alle Seiten heißt: jede Änderung kann andere Seiten treffen. Deshalb vor und nach jeder Änderung an
`sources.py`, `portal_api.py` oder der Ortsauflösung:

```
cd scan
python regress.py            # 35 Seiten aller Bauarten lesen, mit Sollwerten vergleichen (Exit-Code 1 = Rückschritt)
python regress.py SAP MBDA   # nur einzelne Seiten
python regress.py --update   # Sollwerte neu schreiben, nur nach geprüftem Lauf
```

Die Seiten stehen in `scan/regress_sites.tsv` (neue Sonderfälle dort ergänzen, bevor der Leser für sie geändert
wird), die Sollwerte in `scan/regress_baseline.json`. Im Betrieb schützt `saas.slump`: liefert eine Seite plötzlich
weniger als 40 % der letzten Lesung, bleibt die letzte gute Lesung gültig, bis der nächste Lauf es bestätigt.

## Lokal testen

```bash
pip install -r requirements.txt && python -m playwright install chromium
python scan/saas.py crawl --limit 5        # zentraler Abruf, 5 Seiten
python scan/saas.py katalog --limit 20 --no-collect
```

Der frühere persönliche Scanner (`scan/main.py`, Workflow „Stellen-Scan“) wurde am 2026-12-13 entfernt;
er steht in der Git-Geschichte.
