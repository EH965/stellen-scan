# Field

Ein beschriftetes Eingabefeld für Profil, Login und Firmenliste; Label über dem Feld, Hinweis darunter.

Struktur: `div.ss-field` > `label.ss-field__label` (optional `<small>` für „optional“) + `input.ss-input` oder `textarea.ss-input` + `p.ss-field__hint`. Fehler: `ss-field--error` am Container, die Meldung steht im Hinweis und beginnt mit dem Icon `circle-alert`.

Der Konsument liefert `id`/`for`, `name`, Platzhalter und Hinweistext. Platzhalter zeigen ein echtes Beispiel („z. B. Konstrukteur, Mechanical Engineer“), nie das Label noch einmal.

- Do: Pflichtfelder nicht markieren, sondern optionale mit „(optional)“.
- Do: Fehlermeldung sagt, was zu tun ist: „Bitte eine gültige Karriereseite angeben (beginnt mit https://).“
- Don't: Rote Rahmen ohne Text.

Fokus: Rand wird `ink` und 2px stark. Ränder `line-control` (≥ 3:1).
