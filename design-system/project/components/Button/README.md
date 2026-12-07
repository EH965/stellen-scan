# Button

Löst eine Aktion aus oder führt zum nächsten Schritt; Primär ist schwarz (im dunklen Theme weiß), höchstens einmal pro Ansicht.

**Varianten** (Klasse `ss-btn` plus eine davon):

| Klasse | Wann |
|---|---|
| `ss-btn--primary` | Die eine Hauptaktion: „Scan starten“, „Abo abschließen“, „Anmelden“. |
| `ss-btn--secondary` | Zweite Aktion daneben: „Beispiel-Mail ansehen“, „Abbrechen“. |
| `ss-btn--quiet` | Tertiär in Listen und Tabellen: „Bearbeiten“. |
| `ss-btn--inverse` | Hauptaktion auf `surface-inverse` (Hero, dunkle Bänder). |
| `ss-btn--ghost-inverse` | Zweitaktion auf `surface-inverse`. |

**Größen:** Standard 48px (`control-lg`) für Hero, Preiskarte und Formular-Submit; `ss-btn--md` 44px in Dashboard-Köpfen; `ss-btn--sm` 40px im Header. `ss-btn--block` füllt die Breite (Preiskarte, Login).

**Inhalt:** Verb zuerst, Satzanfang groß, kein Ausrufezeichen. Optional ein Lucide-Icon (`ss-icon ss-icon--sm`), nur `arrow-right` hinter dem Text oder ein Icon davor, nie beides.

- Do: „Scan starten“, „Abo verwalten“, „Kostenlos testen“.
- Don't: „Jetzt sofort loslegen!“, „OK“, zwei Primärbuttons nebeneinander.

Deaktiviert: Attribut `disabled` (Button) oder `aria-disabled="true"` (Link). Fokus: 2px `focus-ring` mit 2px Abstand; in einem `.ss-on-inverse`-Container automatisch weiß.
