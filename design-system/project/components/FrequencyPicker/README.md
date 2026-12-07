# FrequencyPicker

Wählt, wie oft der Crawler die Karriereseiten prüft und mailt; drei Kacheln als Radiogruppe.

`fieldset.ss-choices` mit `legend` und drei `label.ss-choice` (verstecktes `input[type=radio]` + `span.ss-choice__box`). Ausgewählt: Fläche `primary`, Text `on-primary`, Häkchen sichtbar. Optionen: „Täglich“, „Alle 3 Tage“, „Wöchentlich“, je mit einem Satz und dem Monatspreis.

Steht im Onboarding (nach dem Unternehmensscan) und in den Abo-Einstellungen. Ein Wechsel gilt ab dem nächsten Scan; der Preis wird anteilig verrechnet. Tastatur: Pfeiltasten wechseln innerhalb der Gruppe (natives Radio-Verhalten), Fokus zeigt den `focus-ring` an der Kachel.
