Stellen-Scan prüft die Karriereseiten der Firmen, die zu deinem Profil passen, und schickt dir neue Stellen per Mail. Das Design übernimmt den Aufbau von ki-bewerbungen (Inter, 8px-Radien, Haarlinien statt Schatten, dunkler Hero, ruhige graue Sektionen) und ersetzt das Grün durch Weiß, Silber und Schwarz.

## Stimme und Inhalt

- Sprich die Person mit **du** an, kleingeschrieben: „Dein Profil“, „Wir schicken dir nur, was neu ist.“
- Sätze kurz und konkret. Zahlen statt Adjektive: „214 Firmen geprüft“, nicht „unzählige Unternehmen“.
- Sagen, was die Maschine tut, ohne Technikwörter: „Wir lesen die Karriereseite“, nicht „Der Crawler parst das ATS“.
- Satzanfang groß, sonst normale Rechtschreibung. Keine Versalien außer dem Firmen-Kicker in der Mail.
- Keine Emojis, keine Ausrufezeichen, keine Dringlichkeit („Nur noch heute!“).
- Buttons: Verb zuerst. „Scan starten“, „Abo verwalten“, „Kostenlos testen“.
- Leere Zustände sagen, wann es weitergeht: „Noch keine neuen Stellen. Nächster Scan: Donnerstag, 20 Uhr.“

Kernsätze der Marke:

> Neue Stellen, bevor andere sie sehen.
> Karriereseiten im Blick. Neue Stellen im Postfach.
> Gemeldet wird nur, was neu ist und zu dir passt.

## Farbe

Die Marke ist schwarz-weiß mit Silber als einzigem Akzent. Farbe für Status gibt es nur klein und immer mit Wort.

- Seiten auf `surface`, abgesetzte Sektionen (So funktioniert es, Preise, Dashboard) auf `surface-muted`, Karten darauf auf `surface-raised` mit Rand `line`.
- Text: `ink` für Überschriften und Fließtext, `ink-muted` für Beschreibungen und Navigation, `ink-subtle` für Fußnoten und Zeitangaben.
- Hauptaktion: `primary` mit `on-primary`. Im hellen Theme schwarz, im dunklen weiß. Pro Ansicht eine.
- Dunkle Bänder (Hero, Footer, Mail-Kopf): `surface-inverse` mit `ink-inverse` und `ink-inverse-muted`. Container bekommt die Klasse `ss-on-inverse`.
- `silver` ist die Markenfarbe für Akzente auf Dunkel (Eyebrow, Scan-Raster, Treffer-Punkte) und für große Flächen. Nie als Textfarbe auf Weiß.
- `silver-soft` als Grund für Badges, ausgewählte Zeilen und die Spur des Fortschrittsbalkens.
- Ränder von Bedienelementen in `line-control` (≥ 3:1), Haarlinien zur Gliederung in `line`.
- Status: `positive`, `warning`, `danger` jeweils auf ihrem `-soft`-Grund. Nur für Zustände (Abo aktiv, Grenzfall Ort, Zahlung fehlgeschlagen), nie dekorativ.
- Alle Textpaare erreichen mindestens 4,5:1 in beiden Themes; die Notizen an jedem Token nennen die Flächen.

## Typografie

Eine Familie: **Inter** (Google Fonts, Gewichte 400, 500, 600, 700), Fallback Roboto und Systemschrift. Einbinden über `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap')` oder `next/font/google`.

- `display` (72/90, 700, -0.02em) nur im Hero; mobil `display-mobile` (36/45).
- `page-title` (48/48) als H1 auf Unterseiten.
- `h2` (36/40) für Sektionstitel, mobil `h2-mobile` (30/36). `h3` (24/32) für Panels und Preiskarten, `h4` (20/28) für Kartentitel.
- `lead` (20/32) unter dem Hero-Titel, `body-lg` (18/32) unter Sektionstiteln, `body` (16/28) in Karten, `body-tight` (16/24) in Listen und Formularen.
- `eyebrow` (14/20, 600) über Sektionstiteln: `ink-muted` auf Hell, `silver` auf Dunkel.
- `label` (14/20, 600) für Formularlabels, `small` (14/20) für Firmen- und Ortszeilen, `caption` (12/16) für Fußnoten.
- Preise in 36/40, 700, mit „/ Monat“ in 16px 500 `ink-muted` dahinter.

## Abstände und Layout

- Inhalt maximal `container-max` (1440px) breit, Seitenrand `space-4` mobil und `space-6` ab 640px.
- Sektionen vertikal `space-16`, ab 1024px `space-24`. Sektionskopf zu Raster `space-10`.
- Karten-Raster: 1 Spalte mobil, 3 Spalten ab 768px, Abstand `space-5`. Karten-Padding `space-6`, Panels `space-7`, Preiskarte `space-9`.
- Header `header-height` (72px). Buttons: `control-lg` (48px) für Hero, Preise und Formulare, `control-md` (44px) im Dashboard, `control-sm` (40px) im Header.
- Dashboard: zweispaltig ab 1024px, links Inhalt (≈ 1,45 Anteil), rechts Seitenleiste (≥ 320px).

## Formen, Ränder, Schatten

- Ein Radius für fast alles: `radius-lg` (8px). `radius-md` (6px) für Menüeinträge, `radius-full` für Badges und Fortschrittsbalken.
- Gliedern mit 1px `line`, nicht mit Schatten. `shadow-menu` nur für schwebende Menüs.
- Keine Verläufe, außer der Bildmaske über einem Hero-Foto.
- Keine farbigen Seitenstreifen an Karten. Hervorhebung durch einen 2px-Rahmen in `primary` (empfohlener Plan).

## Zustände und Bewegung

- Hover: `primary` wird `primary-hover`; Sekundärbuttons und Inputs bekommen einen `ink`-Rand; Links und Navigation wechseln von `ink-muted` zu `ink`.
- Fokus: 2px solider Rahmen in `focus-ring` mit 2px Abstand (≥ 3:1 auf allen hellen Flächen). In `.ss-on-inverse` in `ink-inverse`. Inputs zeigen Fokus als 2px-Rand in `ink`.
- Deaktiviert: Grund `silver-soft`, Text `ink-subtle`.
- Bewegung nur für Menüs und Farbwechsel: 150 ms, `ease-out`. Kein Scroll-Reveal, keine Zähler-Animation.

## Bildsprache

- Standard-Hero ohne Foto: `surface-inverse` mit dem Scan-Raster (Punkte im 24px-Abstand, Treffer in `silver`, vier Rahmenecken). Das Raster ist das wiedererkennbare Motiv der Marke.
- Mit Foto: Menschen bei der Jobsuche oder am Arbeitsplatz, natürliches Licht, darüber die Maske `linear-gradient(90deg, rgba(11,12,14,.94) 0%, rgba(11,12,14,.78) 48%, rgba(11,12,14,.18) 100%)`. Fotos eher entsättigt, damit sie zu Schwarz und Silber passen.
- Keine Fremdlogos von Arbeitgebern. In Stellenlisten stehen Initialen in einer `silver-soft`-Kachel.

## Ikonografie

- **Lucide** (`lucide-react` im Web, wie in ki-bewerbungen), 24er Raster, Strich 2, runde Enden, Farbe `currentColor`.
- Größen: 16px in Buttons, Badges und Metazeilen; 20px in Header und Hinweisen; 24px in Schrittkarten.
- Feste Zuordnung: `scan-search` = Marke/Scan, `building-2` = Firma, `map-pin` = Ort, `mail` = Benachrichtigung, `calendar-clock` = Frequenz, `external-link` = Originalanzeige, `user-round` = Profil, `layout-dashboard` = Dashboard, `credit-card` = Abo, `check` = Planmerkmale, `triangle-alert`/`circle-alert`/`circle-check`/`info` = Hinweise.
- Keine Emojis als Icons.

## Komponenten

Alle Komponenten sind reines HTML mit den Klassen aus `components/bundle.css` (Präfix `ss-`). Die Werte kommen ausschließlich aus den Tokens; zum Nachbauen in React/Tailwind die Token-Namen als CSS-Variablen oder Tailwind-Theme übernehmen.

- **Aktionen:** Button
- **Formulare:** Field, FrequencyPicker
- **Status:** Badge, Alert, ScanStatus
- **Inhalte:** Card, JobRow, PricingCard
- **Layout:** Header, Hero, Footer
- **E-Mail:** EmailDigest

Seitenmuster:

- **Startseite:** Header → Hero → „So funktioniert es“ (drei Schrittkarten auf `surface-muted`) → Beispiel-Mail (EmailDigest) neben einem Textblock → Preise (drei PricingCards) → FAQ → Footer.
- **Onboarding:** Profil (Fields) → Unternehmensscan (ScanStatus) → Frequenz (FrequencyPicker) → Zahlung (Stripe Checkout) → Dashboard.
- **Dashboard:** Alert (falls nötig) → neue Stellen (JobRow-Liste) links, Scan-Stand und Abo rechts.
