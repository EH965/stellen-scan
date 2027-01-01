# Stellen-Scan – Webseite

Next.js 16 (App Router), Supabase (Konten, Datenbank), Stripe (Abo), Tailwind mit den Tokens aus
[`../design-system`](../design-system/project/README.md). Der Crawler liegt in [`../scan/saas.py`](../scan/saas.py)
und läuft auf GitHub Actions.

## Ablauf für Nutzer

1. **Registrieren** (`/registrieren`), Mail bestätigen.
2. **Suchprofil** (`/onboarding`): Rollen, verlangte Berufserfahrung (mehrere Stufen), Ort, Umkreis, Branchen,
   Firmengröße, Wunschfirmen, Ausschlüsse.
3. **Stellenscan** (kostenlos, Knopf im Dashboard): `scan/saas.py` sammelt Firmen aus Wunschfirmen, der Liste der
   Top-Arbeitgeber (`scan/top_arbeitgeber.csv`), dem gemeinsamen Firmenkatalog (KI-Recherche je Branche und Region,
   120 Tage gültig, für alle Nutzer wiederverwendet) und der Jobbörse der Arbeitsagentur (mit ähnlichen Jobtiteln).
   Wikidata und OpenStreetMap brachten kaum Treffer und sind raus. Die KI sortiert unpassende Firmen aus. Je Firma sucht er
   die Karriereseite (✓ erreichbar, ✗ nicht gefunden) und zeigt alles live im Dashboard. Danach liest er die Stellen,
   wählt passende aus (mit KI-Prüfung) und schickt eine Mail.
4. **Nacharbeiten** (`/dashboard/firmen`): fehlende Karriereseiten eintragen, eigene Firmen hinzufügen.
5. **Abo** (`/dashboard/abo`): Stripe Checkout, Monatsabo 14,90 € oder 3-Monats-Abo für 8,90 € pro Monat; Mail-Rhythmus frei wählbar.
6. **Regelmäßiger Lauf** (`scan/saas.py run`): liest die Karriereseiten aller fälligen Abonnenten,
   meldet nur neue passende Stellen per Mail und setzt den nächsten Termin.

## Einrichtung

### 1. Supabase (neues Projekt)

- Projekt `stellen-scan` (ID `lvbgaxpuvlzsniseqcfm`, Region eu-central) ist angelegt, das Schema ist eingespielt.
  Für ein weiteres Projekt: SQL Editor → Inhalt von [`supabase/schema.sql`](supabase/schema.sql) ausführen.
- Authentication → URL Configuration: *Site URL* = deine Domain, *Redirect URLs* = `https://deine-domain.de/auth/callback`
  und `http://localhost:3000/auth/callback`.
- Optional: Mailvorlagen unter Authentication → Emails auf Deutsch umstellen.

### 2. Stripe

- Produkt „Stellen-Scan“ mit zwei **monatlich wiederkehrenden** EUR-Preisen anlegen: 14,90 € (`STRIPE_PRICE_MONAT`) und 8,90 € (`STRIPE_PRICE_QUARTAL`, Mindestlaufzeit drei Monate). Die Preise werden vor dem Checkout geprüft.
- Webhook: Endpunkt `https://deine-domain.de/api/stripe/webhook`, Ereignisse `checkout.session.completed`,
  `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.
  Das Signing Secret kommt in `STRIPE_WEBHOOK_SECRET`.
- Kundenportal (Settings → Billing → Customer portal) aktivieren: Zahlungsmethode, Rechnungen, Kündigung zum Periodenende (nicht sofort), kein direkter Tarifwechsel über das Portal. Der Tarifwechsel erfolgt in Stellen-Scan.
- Lokal/Preview ausschließlich mit Stripe-Testschlüsseln, Test-Preisen, Test-Webhook-Secret und separater Test-Supabase-Datenbank arbeiten. Live-Schlüssel werden in Development/Preview abgelehnt. `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
- Die Migration `supabase/migrations/20270101_stripe_payment_status.sql` einspielen: `past_due` bleibt ein verwaltbarer Vertrag, aber ohne Premium-Zugang.
- Die Migration `supabase/migrations/20270101_startscan_paywall.sql` einspielen und Scanner + Web gemeinsam ausrollen. Sie stellt die serverseitige Startscan-Sperre wieder her. Neue Startscans zeigen kostenlos bis zu 10 passende Stellen und 15 automatisch gefundene Firmen; bereits freigegebene alte Treffer werden nicht nachträglich gesperrt. Die Anzeige zählt nur tatsächlich gesperrte verfügbare Ergebnisse.
- Vercel Analytics: im Vercel-Projekt aktivieren und deployen. Das offizielle Tracking-Skript wird nur in Production geladen; private Konto-/Auth-Seiten werden nicht gemessen.

### 3. Umgebungsvariablen

`.env.example` nach `.env.local` kopieren und ausfüllen (auf Vercel dieselben Namen).

### 4. GitHub Actions (Crawler)

Repository → Settings → Secrets and variables → Actions:

| Art | Name | Wert |
|---|---|---|
| Secret | `SAAS_SUPABASE_URL` | URL des neuen Supabase-Projekts |
| Secret | `SAAS_SUPABASE_SERVICE_KEY` | `service_role`-Key des neuen Projekts |
| Secret | `RESEND_API_KEY` | wie beim persönlichen Scan |
| Secret | `EXA_API_KEY` | Optionaler Exa-Starter-Key (ohne Zahlungsmethode) |
| Variable | `SCAN_EXA_TEST_USER_ID` | UUID deines eigenen Testkontos aus Supabase Authentication > Users |
| Variable | `SAAS_MAIL_FROM` | z. B. `Stellen-Scan <scan@deine-domain.de>` (Domain in Resend verifizieren) |
| Variable | `SITE_URL` | `https://deine-domain.de` |

Workflows: `start-scan.yml` (Startscans, alle 15 Minuten und auf Abruf), `saas-run.yml` (jeden Abend).
Damit der Startscan sofort beginnt, braucht die Webseite `GITHUB_DISPATCH_TOKEN` (Fine-grained Token, nur dieses
Repository, Recht „Actions: Read and write“) und `GITHUB_REPOSITORY`.

### Exa-Pilot (kein bezahlter Exa-Tarif)

1. Bei https://dashboard.exa.ai/ einen Starter-Account ohne Zahlungsmethode einrichten. Kein Upgrade und keine automatische Aufladung.
2. Einen API-Key erstellen und als GitHub Actions Secret `EXA_API_KEY` speichern; `SCAN_EXA_TEST_USER_ID` als Repository-Variable auf die UUID deines Testkontos setzen. Für lokale Tests dieselben Werte in `web/.env.local` setzen, nicht committen.
3. In Supabase SQL Editor `supabase/migrations/20270101_exa_free_budget.sql` ausführen. Ohne die Budgetfunktion wird Exa übersprungen.
4. Worker und Webseite deployen. Den erneuten Startscan im Testkonto starten, auf die Hintergrundprüfung warten und die Exa-Zahlen im GitHub-Actions-Protokoll prüfen.

Exa verwendet ausschließlich `lite` mit bis zu 10 Ergebnissen, maximal 3 Anfragen je Startscan und global 2000 Anfragen je UTC-Kalendermonat (aktuell ca. 8 USD, unter 10 USD Starter-Guthaben). Jede Anfrage wird vorab atomar reserviert; bei 402, 429, Fehlern oder ausgeschöpftem Budget läuft der bisherige Scanner ohne Exa weiter. Es gibt keine automatische Aufladung und keine Wiederholungsversuche. Die laufende Überwachung benötigt Exa nicht; sie prüft die neu gefundenen Karriereseiten wie bisher. Die bestehende KI-Auswertung nutzt weiterhin die vorhandene OpenAI-Schnittstelle.

Exa liefert nur mögliche Arbeitgeber und Karriereseiten. Erst der bisherige Leser bestätigt offene Stellen. Der Pilot ist standardmäßig auf genau das Testkonto begrenzt; `SCAN_EXA_PUBLIC=true` ist erst nach Prüfung des Datenschutzrahmens (insbesondere DPA/Übermittlungen) und Aktualisierung der Datenschutzerklärung für weitere Nutzer vorgesehen.

Verbrauch im Supabase SQL Editor kontrollieren: `select month_start, attempts, attempts * 0.004 as max_estimated_usd from public.exa_monthly_usage order by month_start desc;`. Die Schätzung bezieht sich nur auf Exa Lite und zählt auch fehlgeschlagene Versuche vorsichtshalber mit.

Der persönliche Scan (`scan.yml`, `scan/main.py`) läuft unverändert weiter.

## Entwickeln

Einmalig im Projektordner (`stellen-scan/`):

```bash
npm --prefix web install
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m playwright install chromium
```

Danach im Projektordner:

```bash
npm run dev     # Webseite auf http://localhost:3000 und Scan-Worker zusammen
```

Der Worker liest `web/.env.local` (Supabase-Service-Key, `OPENAI_API_KEY` oder `ANTHROPIC_API_KEY`, `RESEND_API_KEY`)
und zeigt beim Start, welche KI er nutzt (`Worker läuft. KI: OpenAI gpt-6-luna …`). Nach einer Änderung
dort `npm run dev` neu starten. Firmensuche ohne Datenbank ausprobieren:
`.venv\Scripts\python scan/saas.py probe --location München --roles "Konstrukteur"`.

Im Betrieb muss der Worker (`python scan/saas.py worker --regular`) dauerhaft auf einem Server laufen,
z. B. auf einem kleinen VPS, Railway oder Fly.io.

## Vor dem Start offen

- Impressum, Datenschutz, AGB/Widerruf (`src/app/impressum`, `datenschutz`, `agb`) sind Platzhalter.
- Stripe-Live-Preise und Webhook-Secret im Dashboard verifizieren. Offline-Zahlungstests: `cd web && npm run test:billing`. Vor Veröffentlichung den vollständigen Ablauf separat im Stripe-Testmodus durchspielen.
- Firmen ohne bekannte Karriereseite werden über die Arbeitsagentur-Suche nach Firmenname gelesen. Echte
  Karriereseiten kommen über „Eigene Firma hinzufügen“ oder einen gepflegten Katalog (`employers.source = 'katalog'`).
