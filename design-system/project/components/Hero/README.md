# Hero

Der Einstieg der Startseite: eine schwarze Fläche mit runden Ecken, Text unten links, rechts das Scan-Raster.

Aufbau wie in ki-bewerbungen: `section` mit 20px Seitenrand, darin `div.ss-hero.ss-on-inverse` (min. 72vh, `radius-lg`). Inhalt: Eyebrow in `silver` mit Icon, `h1.ss-hero__title` (`display`, mobil `display-mobile`), `p.ss-hero__lead` in `ink-inverse-muted`, zwei Buttons (`ss-btn--inverse` + `ss-btn--ghost-inverse`).

Rechts liegt `svg.ss-hero__scan`: ein Punkteraster im 24px-Abstand, einzelne Punkte in `silver` vergrößert (gefundene Stellen), ein Scanrahmen aus vier Ecken. Statt des Rasters darf ein Foto liegen; dann die Verlaufsmaske `linear-gradient(90deg, rgba(11,12,14,.94) 0%, rgba(11,12,14,.78) 48%, rgba(11,12,14,.18) 100%)` darüber, wie im Original mit Grün, jetzt mit `surface-inverse`.

Titel: höchstens 8 Wörter, eine Zusage. Lead: ein Satz, was passiert.
