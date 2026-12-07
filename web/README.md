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
5. **Abo** (`/dashboard/abo`): Stripe Checkout, Preis je Frequenz (täglich, alle 3 Tage, wöchentlich).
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

- Produkt „Stellen-Scan“ mit drei **monatlich wiederkehrenden** Preisen anlegen (täglich, alle 3 Tage, wöchentlich).
  Die IDs (`price_…`) kommen in `STRIPE_PRICE_DAILY`, `STRIPE_PRICE_EVERY3`, `STRIPE_PRICE_WEEKLY`.
- Webhook: Endpunkt `https://deine-domain.de/api/stripe/webhook`, Ereignisse `checkout.session.completed`,
  `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
  Das Signing Secret kommt in `STRIPE_WEBHOOK_SECRET`.
- Kundenportal (Settings → Billing → Customer portal) aktivieren: Zahlungsmethode, Rechnungen, Kündigung.
- Lokal testen: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

### 3. Umgebungsvariablen

`.env.example` nach `.env.local` kopieren und ausfüllen (auf Vercel dieselben Namen).

### 4. GitHub Actions (Crawler)

Repository → Settings → Secrets and variables → Actions:

| Art | Name | Wert |
|---|---|---|
| Secret | `SAAS_SUPABASE_URL` | URL des neuen Supabase-Projekts |
| Secret | `SAAS_SUPABASE_SERVICE_KEY` | `service_role`-Key des neuen Projekts |
| Secret | `RESEND_API_KEY` | wie beim persönlichen Scan |
| Variable | `SAAS_MAIL_FROM` | z. B. `Stellen-Scan <scan@deine-domain.de>` (Domain in Resend verifizieren) |
| Variable | `SITE_URL` | `https://deine-domain.de` |

Workflows: `start-scan.yml` (Startscans, alle 15 Minuten und auf Abruf), `saas-run.yml` (jeden Abend).
Damit der Startscan sofort beginnt, braucht die Webseite `GITHUB_DISPATCH_TOKEN` (Fine-grained Token, nur dieses
Repository, Recht „Actions: Read and write“) und `GITHUB_REPOSITORY`.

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
- Preise in `src/lib/plans.ts` sind Platzhalter und müssen zu den Stripe-Preisen passen.
- Firmen ohne bekannte Karriereseite werden über die Arbeitsagentur-Suche nach Firmenname gelesen. Echte
  Karriereseiten kommen über „Eigene Firma hinzufügen“ oder einen gepflegten Katalog (`employers.source = 'katalog'`).
